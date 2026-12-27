import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar, Card, InkCard, VoltBar } from "@/components/ui";
import { Spark, WeekStrip } from "@/components/training/bits";
import { DailyCard } from "@/components/training/training-card";
import { canActFor } from "@/lib/acting";
import { store } from "@/lib/store";
import { BODY_LABEL, fmt, fmtDelta, KID_EFFORT, sessionByKey, shortDate } from "@/lib/training/engine";
import { athleteFor } from "@/lib/training/load";

function effortLabel(scale: "kid" | "rpe", v: number | null) {
  if (v === null) return null;
  return scale === "rpe" ? `RPE ${v}` : KID_EFFORT.find((e) => e.v === v)?.label ?? null;
}

export default async function TrainingHome({ params, searchParams }: PageProps<"/train/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const person = (await store.people()).find((p) => p.slug === slug);
  if (!person) notFound();
  const [allowed, a, me] = await Promise.all([canActFor(person.id), athleteFor(person.id), store.me()]);
  if (!allowed) redirect(`/who/${slug}`);
  const back = me?.role === "parent" && me.id !== person.id ? "/parents/training" : `/me/${slug}`;

  if (!a) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
        <Link href={back} className="eyebrow">← Back</Link>
        <h1 className="display text-[36px]">Training</h1>
        <Card className="p-5 text-sm text-muted">No training plan yet. Mom or Dad can pick one on the Parents page.</Card>
      </main>
    );
  }

  const { program, week } = a;
  const justDid = typeof sp.done === "string" ? sessionByKey(program, sp.done, a.plan.startedOn)?.session : undefined;
  const prs = typeof sp.pr === "string" ? sp.pr.split("|").filter(Boolean) : [];
  const phaseIdx = program.phases.findIndex((p) => p.name === week.phase);
  const levelWeeks = a.nextLevel ? program.levels!.find((l) => l.name === a.level)! : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-3.5 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <header className="flex items-center justify-between gap-3">
        <Link href={back} className="eyebrow">← {back === "/parents/training" ? "Parents" : "My day"}</Link>
        <span className="eyebrow">{program.sport}</span>
      </header>
      <div className="flex items-center gap-3">
        <Avatar initials={person.initials} size={44} done={a.doneThisWeek === a.sessions.length} />
        <div>
          <h1 className="display text-[32px]">{program.title}</h1>
          <p className="text-sm font-semibold text-muted">{program.tagline}</p>
        </div>
      </div>

      {justDid && (
        <section className="rounded-card bg-volt p-5 text-onvolt" role="status">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em]">Logged</p>
          <p className="display mt-1 text-[30px]">{justDid.title} done</p>
          <p className="mt-1 text-sm font-bold">
            {justDid.key === a.daily?.session.key
              ? a.daily.streak > 1 ? `${a.daily.streak} days in a row.` : "Day one of the streak."
              : justDid.optional ? "Extra work. Nice." : a.doneThisWeek === a.sessions.length ? `Week ${a.weekNo} complete. ${a.weekStreak > 1 ? `${a.weekStreak} full weeks in a row.` : "That's how it's done."}` : `${a.doneThisWeek} of ${a.sessions.length} this week.`}
          </p>
          {prs.length > 0 && <p className="mt-2 text-sm font-black ">New best: {prs.join(" · ")}</p>}
        </section>
      )}

      {/* iPhone: one column. iPad: this week's work on the left, progress and the plan beside it. */}
      <div className="grid grid-cols-1 items-start gap-3.5 md:grid-cols-2 md:gap-5">
        <div className="flex min-w-0 flex-col gap-3.5">
          <InkCard className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">
              {a.started ? `Week ${a.weekNo} of ${program.weeks.length}` : `Starts ${shortDate(a.plan.startedOn)}`} · {week.phase}
              {week.easy ? " · Light week" : ""}
            </p>
            {a.finished ? (
              <>
                <p className="display mt-2 text-[30px]">Program complete</p>
                <p className="mt-1 text-sm text-[#c5d3ce]">{a.totalDone} sessions logged. Ask Mom or Dad what&apos;s next.</p>
              </>
            ) : a.next ? (
              <>
                <p className="display mt-2 text-[34px]">{a.next.title}</p>
                <p className="mt-1 text-sm text-[#c5d3ce]">
                  {a.next.focus} · {a.next.minutes} min
                </p>
                <Link href={`/train/${slug}/${a.next.key}`} className="mt-4 inline-block rounded-btn bg-volt px-5 py-3 text-sm font-black text-onvolt">
                  {a.started ? "Start session" : "Get a head start"}
                </Link>
              </>
            ) : (
              <>
                <p className="display mt-2 text-[30px]">Week done</p>
                <p className="mt-1 text-sm text-[#c5d3ce]">Every session this week is in. Rest up. Next week: {program.weeks[a.weekNo]?.theme ?? "keep going"}</p>
              </>
            )}
            <p className="mt-4 text-[13px] text-[#c5d3ce]">{week.theme}</p>
            {a.daysToTarget !== null && a.daysToTarget > 0 && program.target && (
              <p className="mt-1 text-[13px] font-bold">
                {a.daysToTarget} days to {program.target.label.toLowerCase()}
              </p>
            )}
          </InkCard>

          <DailyCard a={a} slug={slug} />

          <Card className="px-4 py-1">
            <div className="flex items-baseline justify-between pt-3">
              <span className="eyebrow">This week</span>
              <span className="text-xs font-bold text-muted">
                {a.doneThisWeek} of {a.sessions.length}
                {a.weekStreak > 0 ? ` · ${a.weekStreak}-week streak` : ""}
              </span>
            </div>
            <ul>
              {a.sessions.map((s) => (
                <li key={s.key} className="border-t border-line first:border-0">
                  <Link href={`/train/${slug}/${s.key}`} className="flex min-h-[58px] items-center gap-3 py-2.5">
                    <span
                      className={`grid h-8 w-8 flex-none place-items-center rounded-full border-2 text-[10px] font-black ${
                        s.done ? "border-ink bg-ink text-oninv" : a.next?.key === s.key ? "border-ink" : "border-ring text-muted"
                      }`}
                    >
                      {s.done ? (
                        <svg width="16" height="16" viewBox="0 0 16 16" aria-label="Done">
                          <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : (
                        s.day.slice(0, 2)
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[15px] ${s.done ? "font-semibold text-muted" : "font-extrabold"}`}>{s.title}</span>
                      <span className="block text-xs text-muted">
                        {s.done
                          ? [shortDate(s.done.onDate), effortLabel(program.effortScale, s.done.effort), s.done.body ? BODY_LABEL[s.done.body] : null].filter(Boolean).join(" · ")
                          : `${s.minutes} min · ${s.focus}`}
                      </span>
                    </span>
                    {a.next?.key === s.key && <span className="rounded-[6px] bg-volt px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-onvolt">Next</span>}
                  </Link>
                </li>
              ))}
            </ul>
            {a.extras.length > 0 && (
              <ul className="border-t border-line">
                {a.extras.map((s) => (
                  <li key={s.key}>
                    <Link href={`/train/${slug}/${s.key}`} className="flex min-h-[52px] items-center gap-3 py-2.5">
                      <span className={`grid h-8 w-8 flex-none place-items-center rounded-full border-2 border-dashed text-[9px] font-black ${s.done ? "border-ink bg-ink text-oninv" : "border-ring text-muted"}`}>
                        {s.done ? "✓" : "+"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-extrabold">{s.title} <span className="text-[11px] font-bold uppercase tracking-wide text-muted">Optional</span></span>
                        <span className="block text-xs text-muted">{s.done ? shortDate(s.done.onDate) : `${s.minutes} min · ${s.focus}`}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

        </div>

        <div className="flex min-w-0 flex-col gap-3.5">
          {a.level && (
            <Card className="p-4">
              <div className="flex items-baseline justify-between">
                <span className="eyebrow">Level</span>
                <span className="text-xs font-bold text-muted">{a.nextLevel ? `${a.nextLevel.name} in ${a.nextLevel.inWeeks} ${a.nextLevel.inWeeks === 1 ? "week" : "weeks"}` : "Top level"}</span>
              </div>
              <p className="display mt-1.5 text-[30px]">{a.level}</p>
              {levelWeeks && a.nextLevel && (
                <div className="mt-2">
                  <VoltBar dark={false} pct={((a.weekNo - levelWeeks.fromWeek + a.doneThisWeek / a.sessions.length) / (a.weekNo - levelWeeks.fromWeek + a.nextLevel.inWeeks)) * 100} />
                </div>
              )}
            </Card>
          )}

          <Card className="p-4">
            <div className="flex items-baseline justify-between">
              <span className="eyebrow">{a.level ? "My records" : "Marks"}</span>
              <span className="text-xs font-bold text-muted">Best · change since first test</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {a.bests.map((b) => {
                const delta = b.first !== null && b.best !== null && b.history.length > 1 ? b.best - b.first : null;
                const improved = delta !== null && (b.metric.lowerIsBetter ? delta < 0 : delta > 0);
                return (
                  <div key={b.metric.key} className="rounded-[10px] border border-line p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{b.metric.label}</p>
                    <p className="display mt-1 text-[26px]">{fmt(b.metric, b.best)}</p>
                    <div className="mt-1 flex items-end justify-between gap-2">
                      <span className="text-[11px] font-bold text-muted">
                        {delta === null
                          ? b.best === null ? "Not tested yet" : "First mark"
                          : improved
                            ? fmtDelta(b.metric, delta)
                            : "Holding"}
                      </span>
                      <Spark values={b.history.map((h) => h.value)} lowerIsBetter={b.metric.lowerIsBetter} width={64} height={22} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="p-4">
            <span className="eyebrow">The plan</span>
            <div className="mt-3">
              <WeekStrip weeks={a.weekly} current={a.started ? a.weekNo : 0} />
            </div>
            <ol className="mt-3">
              {program.phases.map((p, i) => (
                <li key={p.name} className={`flex gap-3 border-t border-line py-2.5 first:border-0 ${i === phaseIdx ? "" : "opacity-60"}`}>
                  <span className={`mt-0.5 h-3 w-3 flex-none rounded-full ${i < phaseIdx ? "bg-ink" : i === phaseIdx ? "bg-volt ring-2 ring-ink" : "border-2 border-ring"}`} />
                  <div>
                    <p className="text-sm font-extrabold">
                      {p.name} <span className="font-semibold text-muted">· {p.weeks}</span>
                    </p>
                    <p className="text-xs text-muted">{p.goal}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          {a.recent.length > 0 && (
            <Card className="px-4 py-3">
              <span className="eyebrow">Recent</span>
              <ul className="mt-1">
                {a.recent.map((l) => (
                  <li key={l.id} className="flex items-baseline justify-between gap-3 border-t border-line py-2 first:border-0">
                    <span className="text-sm font-bold">
                      {l.title} <span className="font-semibold text-muted">· wk {l.weekNo}</span>
                      {l.note && <span className="block text-xs font-medium text-muted">&ldquo;{l.note}&rdquo;</span>}
                    </span>
                    <span className="flex-none text-xs font-semibold text-muted">{shortDate(l.onDate)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <details className="rounded-card border border-line bg-card p-4">
            <summary className="eyebrow cursor-pointer">How this plan works</summary>
            <p className="mt-2 text-sm text-muted">{program.summary}</p>
            <ul className="mt-2 list-disc pl-5 text-sm text-muted">
              {program.principles.map((p) => (
                <li key={p} className="mt-1">{p}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </main>
  );
}
