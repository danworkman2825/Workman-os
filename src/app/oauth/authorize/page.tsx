import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Card, Wordmark } from "@/components/ui";
import { allowedRedirect, mcpUrl, sealCode } from "@/lib/connector/oauth";
import { hasSupabase, supabaseDetached } from "@/lib/supabase";

export const metadata = { title: "Connect to Workman OS" };

// Consent screen for the ChatGPT / Claude connector. A parent proves it's them with an email
// code. That makes a separate session just for the connector, so this browser stays signed in.
const KEYS = ["response_type", "client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "scope", "resource"] as const;
type Req = Record<(typeof KEYS)[number], string>;

function readReq(src: (k: string) => unknown): Req {
  return Object.fromEntries(KEYS.map((k) => [k, typeof src(k) === "string" ? (src(k) as string) : ""])) as Req;
}

async function base() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

function problem(r: Req, b: string): string | null {
  if (r.response_type !== "code") return "This link is missing part of the sign-in request.";
  if (!r.client_id) return "This link doesn't say which app is asking.";
  if (!allowedRedirect(r.redirect_uri)) return "Only ChatGPT and Claude can connect to Workman OS.";
  if (!r.code_challenge || r.code_challenge_method !== "S256") return "This app's sign-in request isn't secure enough.";
  if (r.resource && r.resource.replace(/\/$/, "") !== mcpUrl(b)) return "This request is for a different server.";
  return null;
}

function back(r: Req, b: string, params: Record<string, string>) {
  const u = new URL(r.redirect_uri);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (r.state) u.searchParams.set("state", r.state);
  u.searchParams.set("iss", b);
  return u.toString();
}

function self(r: Req, extra: Record<string, string>) {
  const q = new URLSearchParams({ ...r, ...extra });
  return `/oauth/authorize?${q}`;
}

async function sendCode(form: FormData) {
  "use server";
  const r = readReq((k) => form.get(k));
  const b = await base();
  if (problem(r, b)) redirect(self(r, {}));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!hasSupabase) redirect(self(r, { sent: "1", email }));
  const { error } = await supabaseDetached().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  const tooSoon = error?.code === "over_email_send_rate_limit" || error?.status === 429;
  if (error && !tooSoon) redirect(self(r, { error: "send", email }));
  redirect(self(r, { sent: "1", email }));
}

async function approve(form: FormData) {
  "use server";
  const r = readReq((k) => form.get(k));
  const b = await base();
  if (problem(r, b)) redirect(self(r, {}));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const token = String(form.get("code") ?? "").replace(/\D/g, "");
  if (!hasSupabase) redirect(self(r, { sent: "1", email, error: "code" }));
  const { data, error } = await supabaseDetached().auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.session || !data.user) redirect(self(r, { sent: "1", email, error: "code" }));
  const s = data.session!;
  // Grown-ups only: kids, Leo and the kitchen account can't connect a chatbot to the family's data.
  const { data: me } = await supabaseDetached(s.access_token)
    .from("wos_people")
    .select("role")
    .eq("auth_user_id", data.user!.id)
    .maybeSingle();
  if (me?.role !== "parent") {
    redirect(self(r, { error: "parent" }));
  }
  const code = sealCode({
    access: s.access_token,
    refresh: s.refresh_token,
    expiresIn: s.expires_in,
    challenge: r.code_challenge,
    redirectUri: r.redirect_uri,
    clientId: r.client_id,
  });
  redirect(back(r, b, { code }));
}

async function deny(form: FormData) {
  "use server";
  const r = readReq((k) => form.get(k));
  const b = await base();
  if (problem(r, b)) redirect("/");
  redirect(back(r, b, { error: "access_denied" }));
}

function appName(r: Req) {
  return /claude\.(ai|com)/.test(r.redirect_uri) ? "Claude" : "ChatGPT";
}

export default async function Authorize({ searchParams }: PageProps<"/oauth/authorize">) {
  const q = await searchParams;
  const r = readReq((k) => q[k]);
  const b = await base();
  const bad = problem(r, b);
  const email = typeof q.email === "string" ? q.email : "";
  const sent = q.sent === "1";
  const error = typeof q.error === "string" ? q.error : null;
  const app = appName(r);
  const field = "rounded-btn border border-line bg-card px-4 py-3.5 font-semibold";
  const hidden = KEYS.map((k) => <input key={k} type="hidden" name={k} value={r[k]} />);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center gap-6 px-6 py-10">
      <Wordmark />
      {bad ? (
        <div>
          <h1 className="display text-[36px]">Can&apos;t connect</h1>
          <p className="mt-2 text-sm font-medium text-muted">{bad}</p>
        </div>
      ) : (
        <>
          <div>
            <p className="eyebrow">Connect {app}</p>
            <h1 className="display mt-1 text-[36px] leading-[0.95]">Let {app} run Workman OS for you</h1>
          </div>
          <Card className="flex flex-col gap-2 p-4 text-sm font-medium">
            <p className="font-bold">{app} will be able to, as you:</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-muted">
              <li>See the family&apos;s jobs, gigs, goals, money, calendar, training and gym plans</li>
              <li>Add events, gigs, goals and jobs</li>
              <li>Pay gigs and remove things, after {app} asks you to confirm</li>
            </ul>
            <p className="text-muted">Only Mom and Dad can connect. Remove it any time in {app}&apos;s settings.</p>
          </Card>
          {error === "parent" && (
            <p className="text-sm font-semibold" role="alert">
              That account isn&apos;t a parent in Workman OS, so it can&apos;t connect.
            </p>
          )}
          {!sent ? (
            <form action={sendCode} className="flex flex-col gap-3">
              {hidden}
              <input name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={email} placeholder="Your email" className={field} />
              {error === "send" && <p className="text-sm font-semibold" role="alert">That email isn&apos;t set up for Workman. Check the spelling.</p>}
              <SubmitButton className="rounded-btn bg-volt py-4 font-black uppercase italic text-onvolt" pending="Sending…">Email me a code</SubmitButton>
            </form>
          ) : (
            <form action={approve} className="flex flex-col gap-3">
              {hidden}
              <input type="hidden" name="email" value={email} />
              <p className="text-sm font-medium text-muted">
                We sent a code to <b className="text-ink">{email}</b>.
              </p>
              <input name="code" inputMode="numeric" autoComplete="one-time-code" required placeholder="123456" className={`${field} text-center text-2xl tracking-[0.3em]`} />
              {error === "code" && <p className="text-sm font-semibold" role="alert">That code didn&apos;t work. Check the newest email.</p>}
              <SubmitButton className="rounded-btn bg-volt py-4 font-black uppercase italic text-onvolt" pending="Connecting…">Allow {app}</SubmitButton>
            </form>
          )}
          <form action={deny}>
            {hidden}
            <button className="eyebrow w-full text-center">Cancel</button>
          </form>
        </>
      )}
    </main>
  );
}
