import Link from "next/link";
import { cookies } from "next/headers";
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

export default async function ScoutPage() {
  const { speaker, people, onKitchen } = await currentSpeaker();

  if (!speaker) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-5 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
        <Link href="/" className="eyebrow">← Board</Link>
        <div>
          <p className="eyebrow">Scout</p>
          <h1 className="display mt-1 text-[40px]">Who&apos;s asking?</h1>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {people.map((p) => (
            <Link key={p.id} href={`/who/${p.slug}?next=/scout`} className="flex flex-col items-center gap-2.5 rounded-card border border-line bg-card px-2 py-4">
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
  const ready = brainReady();

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-3.5 px-5 pt-[max(22px,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href={back} aria-label="Back" className="eyebrow">←</Link>
          <h1 className="display text-[32px]">Scout</h1>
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
            <span className="eyebrow">What Scout did for the crew</span>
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

      {!ready && (
        <Card className="px-4 py-4">
          <p className="eyebrow">Almost ready</p>
          {speaker.role === "parent" ? (
            <p className="mt-1.5 text-sm font-medium">
              Scout is built and waiting for its brain. Add an <b>ANTHROPIC_API_KEY</b> in the Vercel project&apos;s environment variables (with a monthly spend limit in the Claude Console) and redeploy. Requests from the kids still show up here meanwhile.
            </p>
          ) : (
            <p className="mt-1.5 text-sm font-medium">Scout is almost ready. Mom and Dad are switching it on.</p>
          )}
        </Card>
      )}

      <Chat
        name={speaker.displayName}
        role={speaker.role}
        ready={ready}
        initial={toChat(convo.messages, actions)}
        ideas={suggestions(speaker)}
        readAloud={speaker.role === "little"}
      />

    </main>
  );
}
