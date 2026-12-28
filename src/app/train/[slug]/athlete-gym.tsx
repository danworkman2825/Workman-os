import type { ReactNode } from "react";
import Link from "next/link";
import { Chip } from "@/app/gym/gym-ui";
import { Spark } from "@/components/training/bits";
import { PlanCards } from "@/components/training/plan-cards";
import { Thumb } from "@/components/training/video";
import { Avatar, Card, InkCard, colorFor } from "@/components/ui";
import { todayISO, weekdayIndex } from "@/lib/dates";
import { gym } from "@/lib/gym/data";
import { exercise } from "@/lib/gym/library";
import { addDays, mondayOf } from "@/lib/gym/program";
import { e1rm, fmtTime, itemName, targetText, type GymSession, type SetRow } from "@/lib/gym/progress";
import { DOW } from "@/lib/training/customize";
import { fmt, fmtDelta, shortDate, workoutToday, type Athlete, type SessionState } from "@/lib/training/engine";
import { gymItems, planKeyOf } from "@/lib/training/gym";
import type { Videos } from "@/lib/training/moves";
import type { Session } from "@/lib/training/types";
import type { Person } from "@/lib/types";
import { startFromPlan, startOwnFor } from "../gym-actions";

type Tab = "today" | "log" | "plan";
type Props = {
  a: Athlete; person: Person; people: Person[]; all: Map<string, Athlete>; videos: Videos; back: string; asParent: boolean;
  tab: string | string[] | undefined;
  /** A workout tapped in the week, to look at before starting it. */
  pick: string | string[] | undefined;
  /** The every-day fitness jobs, under today's workout. */
  fitness: ReactNode;
};

/** The parents' Gym, running on a kid's own training plan: Today, Log and Plan, with every set logged. */
export async function AthleteGym({ a, person, people, all, videos, back, asParent, tab: rawTab, pick, fitness }: Props) {
  const tab: Tab = rawTab === "log" || rawTab === "records" ? "log" : rawTab === "plan" ? "plan" : "today";
  const [history, sessions] = await Promise.all([gym.history(person.id), gym.sessions([person.id], addDays(mondayOf(todayISO()), -7 * 11))]);
  const base = `/train/${person.slug}`;
  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-14 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <header className="flex flex-col gap-3">
        <div className="flex min-h-[36px] items-center justify-between gap-3">
          <Link href={back} className="eyebrow">← {asParent ? "Parents" : "My day"}</Link>
          <div className="flex items-center gap-2">
            {asParent && <Link href={`/parents/training/${person.slug}`} className="rounded-btn border border-ring bg-card px-3 py-2 text-xs font-bold">Change workouts</Link>}
            <span className="text-sm font-bold">{person.displayName}</span>
            <Avatar initials={person.initials} size={32} color={colorFor(person.id, people)} />
          </div>
        </div>
        <div className="flex items-end justify-between gap-3">
          <h1 className="display text-[40px]">Gym</h1>
          <nav className="flex gap-1 rounded-btn border border-line bg-card p-1" aria-label="Gym">
            {(["today", "log", "plan"] as const).map((t) => (
              <Link key={t} href={t === "today" ? base : `${base}?tab=${t}`} aria-current={tab === t ? "page" : undefined} className={`rounded-btn px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide ${tab === t ? "bg-inv text-oninv" : "text-muted"}`}>
                {t}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      {tab === "log" ? <Log a={a} person={person} history={history} sessions={sessions} />
        : tab === "plan" ? <Plan a={a} history={history} />
        : <Today a={a} person={person} people={people} all={all} videos={videos} history={history} sessions={sessions} pick={typeof pick === "string" ? pick : undefined} fitness={fitness} />}
    </main>
  );
}

const COLS = "grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5";
const COL = "flex min-w-0 flex-col gap-4";
const setText = (r: SetRow) =>
  `${r.weight ? `${r.weight} lb` : ""}${r.reps ? `${r.weight ? " x " : ""}${r.reps}${r.weight ? "" : " reps"}` : ""}${r.meters && !r.reps ? ` ${r.meters} m` : ""}${r.seconds ? ` in ${fmtTime(r.seconds)}` : ""}`;

/** Warm-ups and stretches fold into one line so the work and the Start button stay in view. */
function blocksOf(s: Pick<Session, "blocks">, history: SetRow[], easy?: boolean) {
  return s.blocks.map((b, i) => ({
    key: i,
    title: b.title,
    fold: b.items.length > 1 && b.items.every((x) => x.kind === "warmup" || x.kind === "mobility") ? b.items.length : 0,
    items: gymItems({ blocks: [b] }, history, easy),
  }));
}

function Today({ a, person, people, all, videos, history, sessions, pick, fitness }: { a: Athlete; person: Person; people: Person[]; all: Map<string, Athlete>; videos: Videos; history: SetRow[]; sessions: GymSession[]; pick?: string; fitness: ReactNode }) {
  const { program, week } = a;
  const today = todayISO();
  const dow = weekdayIndex();
  const base = `/train/${person.slug}`;
  const list = [...a.sessions, ...a.extras];
  // What's on the big card: the one tapped, or what was finished today, or what's next.
  const s: SessionState | null = list.find((x) => x.key === pick) ?? (a.finished ? null : a.sessions.find((x) => x.dow === dow && x.done?.onDate === today) ?? a.next);
  const saved = s && sessions.find((x) => x.planKey === s.key);
  const active = sessions.find((x) => x.status === "active" && x.id !== saved?.id);
  const when = !s ? "" : !a.started ? `Starts ${shortDate(a.plan.startedOn)}` : s.dow === dow ? "Today" : s.dow === undefined ? "Extra" : s.done ? DOW[s.dow] : `Up next · ${DOW[s.dow]}`;
  const crew = people.filter((p) => p.id !== person.id && all.has(p.id));
  const prs = history.filter((r) => r.isPr).slice(0, 4);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Chip volt>{a.started ? `Week ${a.weekNo} · ${week.phase}${week.easy ? " · Lighter" : ""}` : "Not started yet"}</Chip>
        {a.daysToTarget !== null && a.daysToTarget > 0 && program.target && <Chip>{a.daysToTarget > 13 ? `${Math.round(a.daysToTarget / 7)} wk` : `${a.daysToTarget} days`} to {program.target.label}</Chip>}
        <Chip>{program.sport}</Chip>
      </div>

      {active && (
        <Link href={`/gym/s/${active.id}`} className="flex items-center justify-between rounded-card border-2 border-ink bg-card p-4">
          <span className="font-extrabold">{active.title} is still open</span>
          <span className="text-xs font-black">Resume →</span>
        </Link>
      )}

      <div className={COLS}>
        <div className={COL}>
        {!workoutToday(a) && fitness}
        <InkCard className="p-5">
          {s ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">{when}</p>
                  <p className="display mt-1.5 text-[34px]">{s.title}</p>
                  <p className="mt-1 text-[13px] text-[#c5d3ce]">About {s.minutes} min{s.focus ? ` · ${s.focus}` : ""}</p>
                </div>
                {s.done && <span className="rounded-full bg-volt px-3 py-1 text-xs font-extrabold text-onvolt">Done</span>}
              </div>
              <ol className="mt-4 flex flex-col gap-3">
                {blocksOf(s, history, week.easy).map((b) => (
                  <li key={b.key}>
                    {b.fold ? (
                      <p className="flex items-baseline justify-between gap-3 border-b border-white/10 pb-1.5"><span className="text-[15px] font-bold">{b.title}</span><span className="text-[13px] font-semibold text-[#c5d3ce]">{b.fold} moves</span></p>
                    ) : (
                      <>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9a9ca1]">{b.title}</p>
                        <ul className="mt-1">
                          {b.items.map((i, n) => (
                            <li key={n} className="flex items-center justify-between gap-3 border-b border-white/10 py-1.5 last:border-0">
                              {i.move && videos[i.move] && <Thumb video={videos[i.move]} n={n + 1} className="w-[56px]" />}
                              <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug">{itemName(i)}</span>
                              <span className="max-w-[45%] flex-none text-right text-[13px] font-semibold text-[#c5d3ce]">{targetText(i)}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </li>
                ))}
              </ol>
              {s.swap && !s.done && (
                <details className="mt-3 text-[13px] text-[#c5d3ce]"><summary className="cursor-pointer font-bold">No space or bad weather?</summary><p className="mt-1.5">{s.swap}</p></details>
              )}
              {s.done ? (
                <Link href={saved ? `/gym/s/${saved.id}` : `${base}/${s.key}`} className="mt-5 block rounded-btn border border-white/25 px-4 py-3.5 text-center text-sm font-black">See the session</Link>
              ) : (
                <form action={startFromPlan.bind(null, person.slug, s.key)} className="mt-5">
                  <button className="w-full rounded-btn bg-volt px-4 py-4 text-base font-black text-onvolt">{saved ? "Resume" : a.started ? "Start session" : "Get a head start"}</button>
                </form>
              )}
            </>
          ) : (
            <>
              <p className="display text-[34px]">{a.finished ? "Program complete" : "Week done"}</p>
              <p className="mt-1 text-sm text-[#c5d3ce]">{a.finished ? `${a.totalDone} sessions logged. Ask Mom or Dad what's next.` : `Every workout this week is in. Next week: ${program.weeks[a.weekNo]?.theme ?? "keep going"}`}</p>
            </>
          )}
        </InkCard>
        {workoutToday(a) && fitness}
        </div>

        <div className={COL}>
          <Card className="p-4">
            <div className="flex items-baseline justify-between">
              <p className="eyebrow">This week</p>
              <p className="text-xs font-bold text-muted">{a.doneThisWeek} of {a.sessions.length} sessions{a.weekStreak > 1 ? ` · ${a.weekStreak} full weeks` : ""}</p>
            </div>
            <p className="mt-1 text-xs font-medium text-muted">{week.theme}</p>
            <ul className="mt-3 grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const day = a.sessions.filter((x) => x.dow === d);
                const x = day.find((y) => !y.done) ?? day[0];
                const done = day.length > 0 && day.every((y) => y.done);
                const box = `flex h-[92px] w-full flex-col items-center justify-between rounded-[10px] px-0.5 py-2 ${d === dow && a.started ? "border-2 border-ink" : "border border-line"} ${done ? "bg-inv text-oninv" : "bg-card"}`;
                const inside = (
                  <>
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">{DOW[d]}</span>
                    <span className={`w-full truncate text-center text-[9px] font-extrabold leading-tight tracking-tight md:text-[11px] ${x ? "" : "text-muted"}`}>{x ? x.title.split(/[ +:]/)[0] : "Rest"}</span>
                    <i className={`h-1.5 w-1.5 rounded-full ${done ? "bg-volt" : x ? "bg-ring" : ""}`} />
                  </>
                );
                return <li key={d} className="min-w-0">{x ? <Link href={`${base}?s=${encodeURIComponent(x.key)}`} aria-label={`${DOW[d]}: ${x.title}${done ? ", done" : ""}`} className={box}>{inside}</Link> : <div className={box}>{inside}</div>}</li>;
              })}
            </ul>
            <p className="mt-2 text-[11px] font-medium text-muted">Missed a day? Tap it to do that session today.</p>
            {[...a.sessions.filter((x) => x.dow === undefined), ...a.extras].map((x) => (
              <Link key={x.key} href={`${base}?s=${encodeURIComponent(x.key)}`} className="mt-2 flex min-h-11 items-center justify-between gap-3 border-t border-line pt-2 text-sm">
                <span className="font-extrabold">{x.title}</span>
                <span className="text-xs font-bold text-muted">{x.done ? "Done" : `${x.optional ? "Extra" : x.day} · ${x.minutes} min`}</span>
              </Link>
            ))}
          </Card>

          {crew.length > 0 && (
            <Card className="px-4 py-3">
              <p className="eyebrow">Training today</p>
              <ul className="mt-1">
                {crew.map((p) => {
                  const x = all.get(p.id)!;
                  const did = x.recent.find((l) => l.onDate === today);
                  return (
                    <li key={p.id} className="flex min-h-[44px] items-center gap-3">
                      <Avatar initials={p.initials} size={32} color={colorFor(p.id, people)} done={Boolean(did)} />
                      <span className="text-sm font-extrabold">{p.displayName}</span>
                      <span className="min-w-0 flex-1 truncate text-right text-xs font-semibold text-muted">{did ? `Finished ${did.title}` : x.next?.dow === dow && x.started ? `${x.next.title} is next` : "Rest day"}</span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          {prs.length > 0 && (
            <Card className="p-4">
              <p className="eyebrow">Recent PRs</p>
              <ul className="mt-1">
                {prs.map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm first:border-0">
                    <Link href={liftHref(r.exerciseKey, person)} className="font-bold">{exercise(r.exerciseKey).name}</Link>
                    <span className="flex-none font-semibold text-muted">{setText(r)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-4">
            <p className="eyebrow">Own workout</p>
            <p className="mt-1 text-xs font-medium text-muted">Off-plan day? Build it as you go. It still counts for PRs.</p>
            <form action={startOwnFor.bind(null, person.slug)} className="mt-3 flex gap-2">
              <input name="title" aria-label="Workout name" maxLength={80} placeholder="Arms + abs" className="min-w-0 flex-1 rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" />
              <button className="rounded-btn bg-inv px-4 text-sm font-black text-oninv">Start</button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}

const liftHref = (key: string, p: Person) => `/gym/lift/${encodeURIComponent(key)}?p=${p.slug}`;

function Log({ a, person, history, sessions }: { a: Athlete; person: Person; history: SetRow[]; sessions: GymSession[] }) {
  // The lifts in this week's plan first, then anything else they've put weight on.
  const planned = a.week.sessions.flatMap((s) => gymItems(s, [])).filter((i) => exercise(i.key).measure === "load").map((i) => i.key);
  const best = (key: string) => history.filter((r) => r.exerciseKey === key).reduce<SetRow | null>((b, r) => (e1rm(r.weight, r.reps) > e1rm(b?.weight ?? 0, b?.reps ?? 0) ? r : b), null);
  const lifts = [...new Set([...planned, ...history.filter((r) => r.weight && r.reps).map((r) => r.exerciseKey)])]
    .map((key) => ({ key, best: best(key) }))
    .sort((x, y) => Number(Boolean(y.best)) - Number(Boolean(x.best)))
    .slice(0, 4);
  const byKey = new Map(sessions.map((s) => [planKeyOf(s), s]));
  const weeks = new Map<string, Athlete["recent"]>();
  for (const l of a.recent) weeks.set(mondayOf(l.onDate), [...(weeks.get(mondayOf(l.onDate)) ?? []), l]);

  return (
    <div className={COLS}>
      <div className={COL}>
        {lifts.length > 0 && (
          <InkCard className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">Strength · best estimated max</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {lifts.map(({ key, best: b }) => (
                <li key={key} className="min-w-0">
                  <Link href={liftHref(key, person)} className="block">
                    <p className="truncate text-[11px] font-bold uppercase tracking-wide text-[#9a9ca1]">{exercise(key).name}</p>
                    <p className="display text-[30px]">{b ? Math.round(e1rm(b.weight, b.reps)) : "–"}<span className="ml-1 text-sm not-italic text-[#9a9ca1]">{b ? "lb" : ""}</span></p>
                    {b && <p className="text-[11px] font-semibold text-[#c5d3ce]">{b.weight} x {b.reps}</p>}
                  </Link>
                </li>
              ))}
            </ul>
          </InkCard>
        )}
        <Card className="p-4">
          <p className="eyebrow">Test bests</p>
          <ul className="mt-1">
            {a.bests.map((b) => {
              const delta = b.first !== null && b.best !== null && b.history.length > 1 ? b.best - b.first : 0;
              return (
                <li key={b.metric.key} className="flex min-h-[44px] items-center justify-between gap-3 border-t border-line py-2 text-sm first:border-0">
                  <span className="min-w-0 flex-1 font-bold">{b.metric.label}{delta !== 0 && <span className="font-semibold text-muted"> · {fmtDelta(b.metric, delta)}</span>}</span>
                  {b.history.length > 1 && <Spark values={b.history.map((h) => h.value)} lowerIsBetter={b.metric.lowerIsBetter} width={64} height={22} />}
                  <span className="font-extrabold">{b.best === null ? <span className="text-muted">–</span> : fmt(b.metric, b.best)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      <div className={COL}>
        {[...weeks].map(([w, list]) => (
          <Card key={w} className="p-4">
            <div className="flex items-baseline justify-between">
              <p className="eyebrow">Week of {new Date(`${w}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</p>
              <p className="text-xs font-bold text-muted">{list.length} {list.length === 1 ? "session" : "sessions"}</p>
            </div>
            <ul className="mt-1">
              {list.map((l) => {
                const s = byKey.get(l.sessionKey);
                const href = s ? `/gym/s/${s.id}` : l.open ? `/train/${person.slug}/${l.sessionKey}` : null;
                const row = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-extrabold">{l.title}</span>
                      <span className="block text-xs font-semibold text-muted">{[shortDate(l.onDate), l.minutes ? `${l.minutes} min` : null, l.effort ? `RPE ${l.effort}` : null].filter(Boolean).join(" · ")}</span>
                      {l.note && <span className="block text-xs text-muted">&ldquo;{l.note}&rdquo;</span>}
                    </span>
                    {href && <span className="text-xs font-black text-muted">→</span>}
                  </>
                );
                const cls = "flex min-h-[52px] items-center gap-3 py-2.5";
                return <li key={l.id} className="border-t border-line first:border-0">{href ? <Link href={href} className={cls}>{row}</Link> : <div className={cls}>{row}</div>}</li>;
              })}
            </ul>
          </Card>
        ))}
        {a.recent.length === 0 && <p className="text-sm font-semibold text-muted">Nothing logged yet. Your first session shows up here.</p>}
      </div>
    </div>
  );
}

function Plan({ a, history }: { a: Athlete; history: SetRow[] }) {
  const { program } = a;
  const dow = weekdayIndex();
  const now = Math.max(1, a.weekNo);
  const weeks = program.weeks.slice(now - 1, now + 1);
  return (
    <div className={COLS}>
      <div className={COL}>
        <Card className="p-4">
          <p className="eyebrow">The program</p>
          <p className="display mt-1 text-[24px]">{program.title}</p>
          <p className="mt-1 text-sm font-medium text-muted">{program.tagline}</p>
          <p className="mt-2 text-sm font-bold">Week {now} of {program.weeks.length} · {a.week.phase}{a.week.easy ? " · Lighter week" : ""}</p>
        </Card>
        {weeks.map((w, wi) => (
          <Card key={w.n} className="p-4">
            <p className="eyebrow">{wi === 0 ? (a.started ? "This week" : "First week") : a.started ? "Next week" : "Second week"}</p>
            <ul className="mt-1">
              {w.sessions.map((s) => {
                const isToday = wi === 0 && a.started && s.dow === dow;
                return (
                  <li key={s.key} className="border-t border-line first:border-0">
                    <details open={isToday}>
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-2.5">
                        <span>
                          <span className="block text-[11px] font-bold uppercase tracking-wide text-muted">{s.dow === undefined ? "Extra" : DOW[s.dow]}{isToday ? " · Today" : ""}</span>
                          <span className="block text-[15px] font-extrabold">{s.title}</span>
                        </span>
                        <span className="text-xs font-bold text-muted">{s.minutes} min</span>
                      </summary>
                      <ul className="pb-3">
                        {gymItems(s, history, w.easy).map((i, n) => (
                          <li key={n} className="flex justify-between gap-3 py-1 text-[13px]">
                            <span className="font-semibold">{itemName(i)}</span>
                            <span className="max-w-[45%] flex-none text-right font-bold text-muted">{targetText(i)}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
      <div className={COL}><PlanCards a={a} /></div>
    </div>
  );
}
