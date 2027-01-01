import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Wordmark } from "@/components/ui";
import { nameFrom, safeNext } from "@/lib/own-app";
import { hasSupabase, supabaseServer } from "@/lib/supabase";

// Email passcodes: type your email, get a code, type the code. No passwords.
async function sendCode(form: FormData) {
  "use server";
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const next = safeNext(form.get("next"));
  const keep = next === "/" ? "" : `&next=${encodeURIComponent(next)}`;
  if (!email) redirect(`/login?${keep.slice(1)}`);
  const sb = await supabaseServer();
  // Only people already in the family can sign in; no new accounts from this page.
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  // A double tap sends twice; the second is rate limited but the first code is on its way.
  const tooSoon = error?.code === "over_email_send_rate_limit" || error?.status === 429;
  if (error && !tooSoon) redirect(`/login?error=send&email=${encodeURIComponent(email)}${keep}`);
  redirect(`/login?sent=1&email=${encodeURIComponent(email)}${keep}`);
}

async function verifyCode(form: FormData) {
  "use server";
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const token = String(form.get("code") ?? "").replace(/\D/g, "");
  const next = safeNext(form.get("next"));
  const keep = next === "/" ? "" : `&next=${encodeURIComponent(next)}`;
  const sb = await supabaseServer();
  const { error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (error) redirect(`/login?sent=1&error=code&email=${encodeURIComponent(email)}${keep}`);
  redirect(next);
}

// Kitchen iPad: a family passcode signs in the shared kitchen account (its password stays on the server).
async function kitchenSignIn(form: FormData) {
  "use server";
  const want = process.env.KITCHEN_PASSCODE ?? "";
  const got = String(form.get("passcode") ?? "").replace(/\D/g, "");
  const ok = want.length > 0 && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 1200)); // slow down guessing
    redirect("/login?error=kitchen");
  }
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({
    email: process.env.KITCHEN_EMAIL ?? "",
    password: process.env.KITCHEN_PASSWORD ?? "",
  });
  redirect(error ? "/login?error=kitchen" : "/");
}

export default async function Login({ searchParams }: PageProps<"/login">) {
  if (!hasSupabase) redirect("/");
  const q = await searchParams;
  const next = safeNext(q.next);
  // Opened from someone's own app: their name on top, and no kitchen setup.
  const own = next === "/" ? null : nameFrom(next.slice("/me/".length));
  const email = typeof q.email === "string" ? q.email : "";
  const sent = q.sent === "1";
  const error = typeof q.error === "string" ? q.error : null;
  const field = "rounded-btn border border-line bg-card px-4 py-3.5 font-semibold";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center gap-6 px-6">
      {own ? <p className="brand text-[34px]">{own}</p> : <Wordmark />}
      {!sent ? (
        <>
          <div>
            <h1 className="display text-[40px]">Sign in</h1>
            <p className="mt-2 text-sm font-medium text-muted">Enter your email and we&apos;ll send you a code. No password to remember.</p>
          </div>
          <form action={sendCode} className="flex flex-col gap-3">
            <input type="hidden" name="next" value={next} />
            <input name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={email} placeholder="Email" className={field} />
            {error === "send" && (
              <p className="text-sm font-semibold" role="alert">
                That email isn&apos;t set up for Workman yet. Check the spelling, or ask Dad to add it.
              </p>
            )}
            <SubmitButton className="mt-1 rounded-btn bg-volt py-4 font-black text-onvolt" pending="Sending…">Email me a code</SubmitButton>
          </form>
          {!own && (
            <form action={kitchenSignIn} className="flex flex-col gap-3 border-t border-line pt-6">
              <p className="eyebrow">Kitchen iPad</p>
              <input
                name="passcode"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                required
                placeholder="Family passcode"
                className={`${field} text-center text-xl tracking-[0.3em]`}
              />
              {error === "kitchen" && <p className="text-sm font-semibold" role="alert">That passcode didn&apos;t work.</p>}
              <SubmitButton className="rounded-btn bg-inv py-4 font-black text-oninv" pending="Checking…">Set up kitchen</SubmitButton>
            </form>
          )}
        </>
      ) : (
        <>
          <div>
            <h1 className="display text-[40px]">Check your email</h1>
            <p className="mt-2 text-sm font-medium text-muted">
              We sent a code to <b className="text-ink">{email}</b>. Type it here.
            </p>
          </div>
          <form action={verifyCode} className="flex flex-col gap-3">
            <input type="hidden" name="next" value={next} />
            <input type="hidden" name="email" value={email} />
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              placeholder="123456"
              className={`${field} text-center text-2xl tracking-[0.3em]`}
            />
            {error === "code" && <p className="text-sm font-semibold" role="alert">That code didn&apos;t work. Check the newest email and try again.</p>}
            <SubmitButton className="mt-1 rounded-btn bg-volt py-4 font-black text-onvolt" pending="Checking…">Sign in</SubmitButton>
          </form>
          <a href={`/login?email=${encodeURIComponent(email)}${next === "/" ? "" : `&next=${encodeURIComponent(next)}`}`} className="eyebrow text-center">Use a different email or resend</a>
        </>
      )}
    </main>
  );
}
