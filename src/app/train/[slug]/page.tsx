import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar, Card, InkCard, VoltBar, colorFor } from "@/components/ui";
import { Spark, WeekStrip } from "@/components/training/bits";
import { DailyCard } from "@/components/training/training-card";
import { Thumb } from "@/components/training/video";
import { canActFor } from "@/lib/acting";
import { todayISO, weekdayIndex } from "@/lib/dates";
import { store } from "@/lib/store";
import { DOW } from "@/lib/training/customize";
import { BODY_LABEL, fmt, fmtDelta, KID_EFFORT, sessionByKey, shortDate, type Athlete, type SessionState } from "@/lib/training/engine";
import { athletes } from "@/lib/training/load";
import { flatItems, moveKey, type Videos } from "@/lib/training/moves";
import { workouts } from "@/lib/training/workouts";
import type { Person } from "@/lib/types";

type Tab = "today" | "log" | "records";

function effortLabel(scale: "kid" | "rpe", v: number | null) {
  if (v === null) return null;
  return scale === "rpe" ? `RPE ${v}` : KID_EFFORT.find((e) => e.v === v)?.label ?? null;
}

export default async function TrainingHome({ params, searchParams }: PageProps<"/train/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const people = await store.people();
  const person = people.find((p) => p.slug === slug);
  if (!person) notFound();
  const [allowed, all, me, videos] = await Promise.all([canActFor(person.id), athletes(), store.me(), workouts.videos()]);
  if (!allowed) redirect(`/who/${slug}`);
  const a = all.get(person.id);
  const asParent = me?.role === "parent" && me.id !== person.id;
  const back = asParent ? "/parents/training" : `/me/${slug}`;

  if (!a) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
        <Link href={back} className="eyebrow">← Back</Link>
        <h1 className="display text-[36px]">Training</h1>
        <Card className="p-5 text-sm text-muted">No training plan yet. Mom or Dad can pick one on the Parents page.</Card>
      </main>
    );
  }

  const { program } = a;
  const tab: Tab = sp.tab === "log" || sp.tab === "records" ? sp.tab : "today";
  const justDid =
    typeof sp.done !== "string" ? undefined
    : sp.done.startsWith("mine-") ? { key: sp.done, title: "Your own workout", optional: true }
    : sessionByKey(program, sp.done, a.plan.startedOn)?.session;
  const prs = typeof sp.pr === "string" ? sp.pr.split("|").filter(Boolean) : [];
  const color = colorFor(person.id, people);
  const crew = people.filter((p) => p.id !== person.id && all.has(p.id));

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-3.5 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <header className="flex min-h-[32px] items-center justify-between gap-3">
        <Link href={back} className="eyebrow">← {asParent ? "Parents" : "My day"}</Link>
        {asParent && <Link href={`/parents/training/${slug}`} className="rounded-btn border border-ring bg-card px-3 py-2 text-xs font-bold">Change workouts</Link>}
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar initials={person.initials} size={46} color={color} done={a.doneThisWeek === a.sessions.length} />
          <h1 className="display text-[32px] md:text-[40px]">{program.followAlong ? `Hi ${person.displayName}!` : `${person.displayName}\u2019s Gym`}</h1>
        </div>
        <nav className="flex w-full gap-1 rounded-btn border border-line bg-card p-1 md:w-auto" aria-label="Training">
          {(["today", "log", "records"] as const).map((t) => (
            <Link key={t} href={t === "today" ? `/train/${slug}` : `/train/${slug}?tab=${t}`} aria-current={tab === t ? "page" : undefined} className={`flex-1 rounded-[9px] px-4 py-2.5 text-center text-xs font-extrabold ${tab === t ? "bg-inv text-oninv" : "text-muted"}`}>
              {{ today: "Today", log: "Log", records: "Records" }[t]}
            </Link>
          ))}
        </nav>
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

      {tab === "log" ? <Log a={a} slug={slug} /> : tab === "records" ? <Records a={a} /> : program.followAlong ? <PlayHome a={a} slug={slug} videos={videos} /> : <GymHome a={a} slug={slug} videos={videos} crew={crew} all={all} people={people} />}
    </main>
  );
}

const COLS = "grid grid-cols-1 items-start gap-3.5 md:grid-cols-2 md:gap-5";
const COL = "flex min-w-0 flex-col gap-3.5";

const Check = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-label="Done">
    <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Like the parents' Gym: today's workout with a video by each move, the week, who else is training, records. */
function GymHome({ a, slug, videos, crew, all, people }: { a: Athlete; slug: string; videos: Videos; crew: Person[]; all: Map<string, Athlete>; people: Person[] }) {
  const { program, week } = a;
  const dow = weekdayIndex();
  const isToday = a.next?.dow === dow;
  const top = a.bests.filter((b) => b.best !== null).slice(0, 3);
  const spare = [...a.sessions.filter((s) => s.dow === undefined), ...a.extras];
  return (
    <div className={COLS}>
      <div className={COL}>
        <InkCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-80">
            {a.finished ? "All 12 weeks" : a.next ? `${isToday && a.started ? "Today" : a.started ? `Up next · ${a.next.day}` : `Starts ${shortDate(a.plan.startedOn)}`} · ${a.next.minutes} min` : `Week ${a.weekNo} of ${program.weeks.length}`}
          </p>
          {a.finished ? (
            <>
              <p className="display mt-2 text-[30px]">Program complete</p>
              <p className="mt-1 text-sm opacity-85">{a.totalDone} sessions logged. Ask Mom or Dad what&apos;s next.</p>
            </>
          ) : a.next ? (
            <>
              <p className="display mt-1.5 text-[34px]">{a.next.title}</p>
              {a.next.focus && <p className="mt-1 text-sm opacity-85">{a.next.focus}</p>}
              <MoveList s={a.next} videos={videos} />
              <Link href={`/train/${slug}/${a.next.key}`} className="mt-4 block rounded-btn bg-volt px-5 py-4 text-center text-base font-black text-onvolt">
                {a.started ? "Start" : "Get a head start"}
              </Link>
            </>
          ) : (
            <>
              <p className="display mt-2 text-[30px]">Week done</p>
              <p className="mt-1 text-sm opacity-85">Every workout this week is in. Rest up. Next week: {program.weeks[a.weekNo]?.theme ?? "keep going"}</p>
            </>
          )}
        </InkCard>
      </div>

      <div className={COL}>
        <Card className="p-4">
          <div className="flex items-baseline justify-between">
            <span className="eyebrow">This week</span>
            <span className="text-xs font-bold text-muted">
              {a.doneThisWeek} of {a.sessions.length}{a.weekStreak > 0 ? ` · ${a.weekStreak}-week streak` : ""}
            </span>
          </div>
          <ul className="mt-3 grid grid-cols-7 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const list = a.sessions.filter((s) => s.dow === d);
              const done = list.length > 0 && list.every((s) => s.done);
              const s = list.find((x) => !x.done) ?? list[0];
              const box = `flex h-[84px] w-full min-w-0 flex-col items-center justify-between overflow-hidden rounded-[10px] py-2 ${d === dow && a.started ? "border-2 border-ink" : "border border-line"} ${done ? "bg-inv text-oninv" : ""}`;
              const inside = (
                <>
                  <span className="text-[11px] font-bold">{DOW[d]}</span>
                  <span className={`w-full truncate text-center text-[9px] leading-tight tracking-tight md:text-[11px] ${s ? "font-extrabold" : "font-semibold text-muted"}`}>{s ? s.title.split(/[ +:]/)[0] : "Rest"}</span>
                  <span className="grid h-4 place-items-center">{done ? <Check size={14} /> : list.length > 1 ? <span className="text-[10px] font-bold">{list.length}</span> : s ? <i className="h-1.5 w-1.5 rounded-full bg-ring" /> : null}</span>
                </>
              );
              return <li key={d} className="min-w-0">{s ? <Link href={`/train/${slug}/${s.key}`} aria-label={`${DOW[d]}: ${s.title}${done ? ", done" : ""}`} className={box}>{inside}</Link> : <div className={box}>{inside}</div>}</li>;
            })}
          </ul>
          <p className="mt-2.5 text-xs font-medium text-muted">Missed a day? Tap it and do it today.</p>
          {spare.length > 0 && (
            <ul className="mt-2 border-t border-line">
              {spare.map((s) => (
                <li key={s.key} className="border-t border-line first:border-0">
                  <Link href={`/train/${slug}/${s.key}`} className="flex min-h-[52px] items-center gap-3 py-2">
                    <span className={`grid h-8 w-8 flex-none place-items-center rounded-full border-2 ${s.done ? "border-inv bg-inv text-oninv" : "border-dashed border-ring text-muted"}`}>{s.done ? <Check /> : "+"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-extrabold">{s.title}</span>
                      <span className="block text-xs text-muted">{s.done ? shortDate(s.done.onDate) : `${s.optional ? "Extra" : s.day} · ${s.minutes} min`}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <DailyCard a={a} slug={slug} />

        {crew.length > 0 && (
          <Card className="px-4 py-3.5">
            <span className="eyebrow">Training today</span>
            <ul className="mt-1.5">
              {crew.map((p) => {
                const x = all.get(p.id)!;
                const did = x.recent.find((l) => l.onDate === todayISO());
                return (
                  <li key={p.id} className="flex min-h-[44px] items-center gap-3">
                    <Avatar initials={p.initials} size={32} color={colorFor(p.id, people)} done={Boolean(did)} />
                    <span className="text-[15px] font-extrabold">{p.displayName}</span>
                    <span className="min-w-0 flex-1 truncate text-right text-[13px] text-muted">
                      {did ? `Finished ${did.title}` : x.next?.dow === dow && x.started ? `${x.next.title} is next` : "Rest day"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {top.length > 0 && (
          <Card className="p-4">
            <div className="flex items-baseline justify-between"><span className="eyebrow">My records</span><Link href={`/train/${slug}?tab=records`} className="text-xs font-bold text-muted">See all</Link></div>
            <div className="mt-2 grid grid-cols-3 gap-3">
              {top.map((b) => (
                <div key={b.metric.key} className="min-w-0"><p className="display text-[24px]">{fmt(b.metric, b.best)}</p><p className="mt-0.5 text-xs text-muted">{b.metric.label}</p></div>
              ))}
            </div>
          </Card>
        )}

        <Card className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1"><p className="text-[15px] font-extrabold">Make my own workout</p><p className="text-xs text-muted">Pick from moves you already know.</p></div>
          <Link href={`/train/${slug}/own`} className="flex-none rounded-btn bg-inv px-5 py-3 text-sm font-black text-oninv">Pick</Link>
        </Card>
        <p className="px-1 text-xs font-medium text-muted">
          {a.started ? `Week ${a.weekNo} of ${program.weeks.length} · ${week.phase}${week.easy ? " · Light week" : ""}. ${week.theme}` : week.theme}
          {a.daysToTarget !== null && a.daysToTarget > 0 && program.target ? ` ${a.daysToTarget} days to ${program.target.label.toLowerCase()}.` : ""}
        </p>
      </div>
    </div>
  );
}

/** The first moves of a workout, with a picture for each. Long ones are cut so Start stays in reach. */
function MoveList({ s, videos }: { s: SessionState; videos: Videos }) {
  const items = flatItems(s);
  const shown = items.length > 6 ? items.slice(0, 5) : items;
  const none = !items.some((i) => videos[moveKey(i.name)]);
  return (
    <>
      <ul className="mt-3">
        {shown.map((i, n) => (
          <li key={n} className="flex items-center gap-3 border-t border-white/15 py-2 first:border-0">
            <Thumb video={videos[moveKey(i.name)]} n={n + 1} className="w-[72px] md:w-[88px]" small={none} />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15px] font-bold leading-snug">{i.name}</span>
              <span className="block text-[13px] opacity-80">{i.dose}</span>
            </span>
          </li>
        ))}
      </ul>
      {items.length > shown.length && <p className="border-t border-white/15 pt-2.5 text-[13px] font-bold opacity-80">and {items.length - shown.length} more</p>}
    </>
  );
}

/** For the youngest: one big picture and one big button. */
function PlayHome({ a, slug, videos }: { a: Athlete; slug: string; videos: Videos }) {
  const s = a.finished ? null : a.next;
  const items = s ? flatItems(s) : [];
  const cover = items.map((i) => videos[moveKey(i.name)]).find(Boolean);
  return (
    <div className={COLS}>
      <InkCard className="p-4 text-center">
        {s ? (
          <>
            {cover ? (
              <Link href={`/train/${slug}/${s.key}`} aria-hidden tabIndex={-1}><Thumb video={cover} n={1} className="w-full" play={false} /></Link>
            ) : (
              <ul className="grid grid-cols-2 gap-2">
                {items.slice(0, 6).map((i, n) => <li key={n} className="flex min-h-[58px] items-center justify-center rounded-[12px] bg-white/12 px-2 py-2 text-sm font-bold leading-tight">{i.name.split(/[:(]/)[0]}</li>)}
              </ul>
            )}
            <p className="display mt-4 text-[36px]">{s.title}</p>
            <p className="mt-1 text-base opacity-85">{items.length} {items.length === 1 ? "move" : "moves"} · {s.minutes} minutes</p>
            <Link href={`/train/${slug}/${s.key}`} className="mt-4 block rounded-card bg-volt py-5 text-[26px] font-black text-onvolt active:scale-[0.98]">Play</Link>
          </>
        ) : (
          <div className="py-8"><p className="display text-[36px]">{a.finished ? "You finished it all!" : "All done this week!"}</p><p className="mt-2 text-base opacity-85">{a.finished ? "Ask Mom or Dad what's next." : "Rest up. More next week."}</p></div>
        )}
      </InkCard>
      <div className={COL}>
        <Card className="p-4">
          <div className="flex items-baseline justify-between"><span className="eyebrow">This week</span><span className="text-xs font-bold text-muted">{a.doneThisWeek} of {a.sessions.length} done</span></div>
          <ul className="mt-1">
            {[...a.sessions, ...a.extras].map((x) => (
              <li key={x.key} className="border-t border-line first:border-0">
                <Link href={`/train/${slug}/${x.key}`} className="flex min-h-[64px] items-center gap-3.5 py-2">
                  <span className={`grid h-10 w-10 flex-none place-items-center rounded-full border-[2.5px] text-xs font-black ${x.done ? "border-inv bg-inv text-oninv" : "border-ring text-muted"}`}>{x.done ? <Check size={20} /> : x.dow === undefined ? "+" : x.day}</span>
                  <span className="min-w-0 flex-1 text-lg font-extrabold">{x.title}</span>
                  {a.next?.key === x.key && <span className="rounded-[8px] bg-volt px-2.5 py-1 text-xs font-extrabold text-onvolt">Next</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <DailyCard a={a} slug={slug} />
      </div>
    </div>
  );
}

function Log({ a, slug }: { a: Athlete; slug: string }) {
  if (!a.recent.length) return <Card className="p-5 text-sm text-muted">Nothing here yet. Finish a workout and it shows up here.</Card>;
  return (
    <Card className="px-4 py-1">
      <ul>
        {a.recent.map((l) => {
          const row = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-extrabold">{l.title}</span>
                <span className="block text-xs text-muted">{[l.minutes ? `${l.minutes} min` : null, effortLabel(a.program.effortScale, l.effort), l.body ? BODY_LABEL[l.body] : null].filter(Boolean).join(" · ")}</span>
                {l.note && <span className="block text-xs text-muted">&ldquo;{l.note}&rdquo;</span>}
              </span>
              <span className="flex-none text-xs font-semibold text-muted">{shortDate(l.onDate)}</span>
            </>
          );
          const cls = "flex min-h-[58px] items-center gap-3 py-2.5";
          return <li key={l.id} className="border-t border-line first:border-0">{l.open ? <Link href={`/train/${slug}/${l.sessionKey}`} className={cls}>{row}</Link> : <div className={cls}>{row}</div>}</li>;
        })}
      </ul>
    </Card>
  );
}

function Records({ a }: { a: Athlete }) {
  const { program, week } = a;
  const phaseIdx = program.phases.findIndex((p) => p.name === week.phase);
  const levelWeeks = a.nextLevel ? program.levels!.find((l) => l.name === a.level)! : null;
  return (
    <div className={COLS}>
      <div className={COL}>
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
      </div>
      <div className={COL}>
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
  );
}
