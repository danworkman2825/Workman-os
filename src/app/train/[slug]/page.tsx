import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TaskRow } from "@/app/me/[slug]/task-row";
import { Avatar, Card, VoltBar, colorFor } from "@/components/ui";
import { Spark } from "@/components/training/bits";
import { FitnessCard } from "@/components/training/fitness-card";
import { PlanCards } from "@/components/training/plan-cards";
import { TodayCard } from "@/components/training/today-card";
import { canActFor } from "@/lib/acting";
import { getDay } from "@/lib/board";
import { weekdayIndex } from "@/lib/dates";
import { DAY_NAMES, isOnceAWeek } from "@/lib/jobs";
import { hasGames } from "@/lib/games/dinos";
import { store } from "@/lib/store";
import { DOW } from "@/lib/training/customize";
import { BODY_LABEL, fmt, fmtDelta, KID_EFFORT, sessionByKey, shortDate, type Athlete } from "@/lib/training/engine";
import { athletes } from "@/lib/training/load";
import { trainingToday } from "@/lib/training/today";
import { workouts } from "@/lib/training/workouts";
import { AthleteGym } from "./athlete-gym";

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
  const [allowed, all, me, videos, day] = await Promise.all([canActFor(person.id), athletes(), store.me(), workouts.videos(), getDay(slug)]);
  if (!allowed) redirect(`/who/${slug}`);
  const a = all.get(person.id);
  const asParent = me?.role === "parent" && me.id !== person.id;
  const back = asParent ? `/parents/training/${slug}` : `/me/${slug}`;

  if (!a) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
        <Link href={back} className="eyebrow">← Back</Link>
        <h1 className="display text-[36px]">Training</h1>
        <FitnessCard day={day} title="Today&apos;s training" />
        <Card className="p-5 text-sm text-muted">No training plan yet. Mom or Dad can pick one on the Parents page.</Card>
      </main>
    );
  }

  const { program } = a;
  if (program.gymStyle) return <AthleteGym a={a} person={person} people={people} all={all} videos={videos} back={back} asParent={asParent} tab={sp.tab} pick={sp.s} fitness={<FitnessCard day={day} title="Every day" />} />;
  const tab: Tab = sp.tab === "log" || sp.tab === "records" ? sp.tab : "today";
  const today = day && trainingToday(a, day.items);
  const other = typeof sp.done === "string" && sp.done !== "today" ? (sp.done.startsWith("mine-") ? "Your own workout" : sessionByKey(program, sp.done, a.plan.startedOn)?.session.title) : null;
  const prs = typeof sp.pr === "string" ? sp.pr.split("|").filter(Boolean) : [];
  const dayDone = Boolean(day && day.total > 0 && day.done === day.total);
  const anyDay = day?.items.filter((i) => i.fitness && isOnceAWeek(i)) ?? [];

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1100px] md:px-8">
      <header className="flex min-h-[32px] items-center justify-between gap-3">
        <Link href={tab === "today" ? back : `/train/${slug}`} className="eyebrow flex min-h-[44px] items-center">← {tab !== "today" ? "Today" : asParent ? "Workouts" : "My day"}</Link>
        {asParent ? <Link href={`/parents/training/${slug}`} className="rounded-btn border border-ring bg-card px-3 py-2 text-xs font-bold">Edit workouts</Link> : <span className="flex items-center gap-2 text-sm font-bold">{person.displayName}<Avatar initials={person.initials} size={32} color={colorFor(person.id, people)} /></span>}
      </header>
      <h1 className="display text-[36px] md:text-[44px]">{tab === "log" ? "What I've done" : tab === "records" ? "My records" : program.followAlong ? `Hi ${person.displayName}!` : "Today\u2019s workout"}</h1>

      {tab === "today" && (other || prs.length > 0) && (
        <section className="rounded-card bg-volt px-5 py-4 text-onvolt" role="status">
          {other && <p className="text-lg font-extrabold">{other} done. Nice work!</p>}
          {prs.length > 0 && <p className="text-lg font-extrabold">New best: {prs.join(" · ")}</p>}
        </section>
      )}

      {tab === "log" ? <Log a={a} slug={slug} /> : tab === "records" ? <Records a={a} /> : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[1.45fr_1fr] md:gap-6">
          <div className={COL}>
            {today ? <TodayCard today={today} slug={slug} videos={videos} play={program.followAlong} /> : (
              <Card className="p-6"><p className="display text-[30px]">{a.finished ? "You finished the whole plan!" : "Rest day"}</p><p className="mt-1.5 text-base text-muted">{a.finished ? "Ask Mom or Dad what's next." : a.next ? `Next up: ${a.next.title}${a.next.dow === undefined ? "" : `, ${DAY_NAMES[a.next.dow]}`}.` : "Rest up. More next week."}</p></Card>
            )}
            {today && (
              <p className="px-1 text-[17px] font-bold">
                {hasGames(person)
                  ? dayDone ? "Workout and jobs are done. All your games are open!" : today.done ? "Workout's done. It opened a game on your trail!" : "Finish this and it opens a game."
                  : dayDone ? "Workout and jobs are done. It's game time!" : today.done ? "Workout's done. Finish your jobs, then it's game time." : "Finish this and your jobs, then it's game time."}
              </p>
            )}
          </div>
          <div className={COL}>
            <WeekStrip a={a} slug={slug} />
            {anyDay.length > 0 && (
              <Card className="px-4 pb-1 pt-4"><span className="eyebrow">Any day this week</span><ul>{anyDay.map((i) => <TaskRow key={i.id} id={i.id} title={i.title} done={i.done} points={i.points} />)}</ul></Card>
            )}
            <nav className="flex flex-wrap justify-center gap-x-6 text-[15px] font-bold text-muted" aria-label="More">
              {[["?tab=log", "What I've done"], ["?tab=records", "My records"], ["/own", "Make my own"]].map(([to, label]) => <Link key={to} href={`/train/${slug}${to}`} className="flex min-h-[44px] items-center underline underline-offset-4">{label}</Link>)}
            </nav>
          </div>
        </div>
      )}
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

/** The week at a glance: a circle on each workout day, filled in once it's done. A missed one can be tapped and done today. */
function WeekStrip({ a, slug }: { a: Athlete; slug: string }) {
  const dow = weekdayIndex();
  const spare = [...a.sessions.filter((s) => s.dow === undefined), ...a.extras];
  return (
    <Card className="p-4">
      <ul className="grid grid-cols-7 gap-1">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const list = a.sessions.filter((s) => s.dow === d);
          const done = list.length > 0 && list.every((s) => s.done);
          const s = list.find((x) => !x.done) ?? list[0];
          const now = d === dow;
          const inside = (
            <>
              <span className={`text-[13px] ${now ? "font-extrabold" : "font-semibold text-muted"}`}>{DOW[d]}</span>
              <span className={`grid h-9 w-9 place-items-center rounded-full ${done ? "bg-inv text-oninv" : s ? `border-[2.5px] ${now ? "border-ink" : "border-ring"}` : ""}`}>{done ? <Check /> : s ? null : <i className="h-1.5 w-1.5 rounded-full bg-ring" />}</span>
            </>
          );
          const box = "flex min-h-[72px] flex-col items-center justify-center gap-1.5";
          return <li key={d}>{s ? <Link href={now ? `/train/${slug}/today` : `/train/${slug}/${s.key}`} aria-label={`${DAY_NAMES[d]}: ${s.title}${done ? ", done" : ""}`} className={box}>{inside}</Link> : <div className={box}>{inside}</div>}</li>;
        })}
      </ul>
      {spare.length > 0 && (
        <ul className="mt-2">
          {spare.map((s) => (
            <li key={s.key} className="border-t border-line">
              <Link href={`/train/${slug}/${s.key}`} className="flex min-h-[52px] items-center justify-between gap-3 py-2">
                <span className="text-[15px] font-extrabold">{s.title}</span>
                <span className="text-[13px] font-bold text-muted">{s.done ? "Done" : `Extra · ${s.minutes} min`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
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
  const { program } = a;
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
        <PlanCards a={a} />
      </div>
    </div>
  );
}
