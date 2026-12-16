import Link from "next/link";
import { cookies, headers } from "next/headers";
import { doneForNow } from "@/app/actions";
import { Avatar, Card } from "@/components/ui";
import { brainReady } from "@/lib/agent/brain";
import { agentDb } from "@/lib/agent/db";
import { toChat } from "@/lib/agent/history";
import { FRESH_COOKIE, suggestions } from "@/lib/agent/prompt";
import { currentSpeaker } from "@/lib/agent/speaker";
import { fmtWhen } from "@/lib/agent/time";
import { Chat } from "./chat";
import { RequestCard } from "./request-card";

export default async function JarvisPage() {
  const { speaker, people, onKitchen } = await currentSpeaker();

  if (!speaker) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-5 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
        <Link href="/" className="eyebrow">← Board</Link>
        <div>
          <p className="eyebrow">Jarvis</p>
          <h1 className="display mt-1 text-[40px]">Who&apos;s asking?</h1>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {people.map((p) => (
            <Link key={p.id} href={`/who/${p.slug}?next=/jarvis`} className="flex flex-col items-center gap-2.5 rounded-card border border-line bg-card px-2 py-4">
              <Avatar initials={p.initials} size={52} />
              <span className="display text-[18px]">{p.displayName}</span>
            </Link>
          ))}
        </div>
      </main>
    );
  }

  const fresh = (await cookies()).get(FRESH_COOKIE)?.value === speaker.id;
  const convo = fresh ? { id: "", messages: [] } : await agentDb.conversation(speaker.id);
  const [actions, requests, recentAll] = await Promise.all([
    convo.id ? agentDb.actions(convo.id) : Promise.resolve([]),
    speaker.role === "parent" ? agentDb.requests("open") : Promise.resolve([]),
    speaker.role === "parent" ? agentDb.recentActions(12) : Promise.resolve([]),
  ]);
  const recent = recentAll.filter((a) => a.personId !== speaker.id && a.status !== "proposed");
  const name = (id: string) => people.find((p) => p.id === id)?.displayName ?? "Someone";
  const back = speaker.role === "parent" ? (onKitchen ? "/" : "/parents") : `/me/${speaker.slug}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "workman-os.vercel.app";
  const mcp = `${host.startsWith("localhost") ? "http" : "https"}://${host}/api/mcp`;
  const ready = brainReady();

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-3.5 px-5 pt-[max(22px,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href={back} aria-label="Back" className="eyebrow">←</Link>
          <h1 className="display text-[32px]">Jarvis</h1>
        </div>
        <div className="flex items-center gap-2">
          {onKitchen && (
            <form action={doneForNow}>
              <button className="rounded-btn border border-line px-3 py-2 text-[11px] font-extrabold uppercase">Done</button>
            </form>
          )}
          <Avatar initials={speaker.initials} size={36} />
        </div>
      </header>

      {requests.length > 0 && (
        <Card className="px-4 py-3">
          <div className="flex items-baseline justify-between">
            <span className="eyebrow">Asking you</span>
            <span className="text-xs font-bold text-muted">{requests.length} open</span>
          </div>
          <ul>
            {requests.map((r) => (
              <RequestCard key={r.id} id={r.id} who={name(r.fromPerson)} summary={r.summary.replace(`${name(r.fromPerson)}: `, "")} kind={r.kind} canApprove={Boolean(r.payload.tool)} when={fmtWhen(r.createdAt)} />
            ))}
          </ul>
        </Card>
      )}

      {recent.length > 0 && (
        <details className="group rounded-card border border-line bg-card px-4 py-3">
          <summary className="flex cursor-pointer list-none items-baseline justify-between">
            <span className="eyebrow">What Jarvis did for the crew</span>
            <span className="text-xs font-bold text-muted group-open:hidden">{recent.length} recent</span>
          </summary>
          <ul className="mt-1">
            {recent.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm first:border-0">
                <span className="min-w-0"><b>{name(a.personId)}</b> · {a.summary}</span>
                <span className="flex-none text-[11px] font-semibold text-muted">{fmtWhen(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {!ready && speaker.role === "parent" && onKitchen && (
        <Card className="px-4 py-4">
          <p className="eyebrow">Jarvis lives in ChatGPT</p>
          <p className="mt-1.5 text-sm font-medium">Open ChatGPT on your phone and ask it there. It can do everything in the app as you.</p>
        </Card>
      )}

      {!ready && speaker.role !== "parent" && (
        <Card className="px-4 py-4">
          <p className="eyebrow">Not on yet</p>
          <p className="mt-1.5 text-sm font-medium">Jarvis isn&apos;t switched on for the crew right now. Ask Mom or Dad if you need something.</p>
          <Link href={back} className="mt-3 inline-block rounded-btn bg-volt px-4 py-2 text-xs font-extrabold uppercase text-onvolt">Back</Link>
        </Card>
      )}

      {ready && <Chat
        name={speaker.displayName}
        role={speaker.role}
        ready={ready}
        initial={toChat(convo.messages, actions)}
        ideas={suggestions(speaker)}
        readAloud={speaker.role === "little"}
      />}

      {speaker.role === "parent" && !onKitchen && (
        <details open={!ready} className="group rounded-card border border-line bg-card px-4 py-3">
          <summary className="flex cursor-pointer list-none items-baseline justify-between">
            <span className="eyebrow">{ready ? "" : "Use Jarvis in ChatGPT · "}Connect your own AI (ChatGPT, Claude)</span>
            <span className="text-xs font-bold text-muted group-open:hidden">Set up</span>
          </summary>
          <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 text-sm font-medium">
            <li>On a computer, open <b>chatgpt.com/plugins</b>, tap <b>+</b>, then <b>Add custom MCP server</b>.</li>
            <li>
              Name it Workman OS. Server URL: <code className="break-all rounded bg-soft px-1 font-bold">{mcp}</code>
            </li>
            <li>Pick <b>OAuth</b> for authentication, accept the warning, create it, and install it.</li>
            <li>Sign in with your email code. Then ask things like &quot;add Rocky&apos;s game Saturday at 10&quot;.</li>
          </ol>
          <p className="mt-2 text-xs font-semibold text-muted">Runs on your own plan. Each parent connects separately with their own email code, and it acts as them. Works in ChatGPT, as a custom connector in Claude, or in any agent that speaks MCP. It covers the whole app: jobs, gigs, goals, money, calendar, prizes, homework, training, gym, check-ins and the family pulse.</p>
        </details>
      )}

    </main>
  );
}
