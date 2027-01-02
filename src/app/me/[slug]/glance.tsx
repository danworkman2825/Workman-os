import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { CalendarPulse } from "@/components/calendar/pulse";
import { upNextData } from "@/components/calendar/up-next";
import { EnablePush } from "@/components/enable-push";
import { Avatar, colorFor } from "@/components/ui";
import { addDays, denverDay } from "@/lib/calendar/time";
import { TZ } from "@/lib/dates";
import type { Features } from "@/lib/features";
import { num, type familyGoalProgress } from "@/lib/goals";
import type { HomeworkItem } from "@/lib/homework";
import type { SchoolGlance } from "@/lib/school";
import { THEME_ART, themeFor } from "@/lib/kid-themes";
import type { Athlete } from "@/lib/training/engine";
import { dollars, type DayItem, type Earned, type Gig, type Goal, type Person, type PersonDay } from "@/lib/types";
import { GigRow } from "./gig-row";
import { GlanceTile } from "./glance-tile";
import { HomeworkCard } from "./homework-card";
import { MoodTap } from "./mood-tap";
import { TaskRow } from "./task-row";

/** The school's own site. Until the exact address is set, this is the page where you search for your district. */
const SCHOOL_URL = process.env.SCHOOL_PORTAL_URL || "https://infinitecampus.com/audience/parents-students/login-search";

const TILE = "relative flex min-h-0 min-w-0 flex-col rounded-card p-4";
const PLAIN = `${TILE} border border-line bg-card`;
const GOAL = `${TILE} border border-[#1f9e6e]/25 bg-[color-mix(in_srgb,#1f9e6e_12%,var(--wos-card))]`;

type Props = {
  day: PersonDay;
  people: Person[];
  groups: { part: string; label: string; items: DayItem[] }[];
  jobs: { done: number; total: number; next: DayItem | null };
  athlete: Athlete | null;
  /** Fitness jobs still open today. */
  fitLeft: number;
  clear: boolean;
  streak: number;
  gigs: { mine: Gig[]; open: Gig[]; points: Map<string, number> };
  money: { total: number; recent: Earned[] };
  goal: { goal: Goal; points: number } | null;
  familyGoal: ReturnType<typeof familyGoalProgress>;
  homework: { today: string; items: HomeworkItem[]; none: boolean; checkedBy: string | null };
  on: Features;
  /** Null until the first school update comes in. */
  school: SchoolGlance | null;
};

/**
 * Someone's own app, on their own phone: the whole day on one screen, no scrolling and no bottom menu.
 * Each tile opens what's behind it. The family board is one tap away.
 */
export async function Glance({ day, people, groups, jobs, athlete, fitLeft, clear, streak, gigs, money, goal, familyGoal, homework: hw, on, school }: Props) {
  const me = day.person;
  const theme = themeFor(me.slug);
  const left = jobs.total - jobs.done;
  const openHw = hw.items.filter((i) => !i.done).length;
  const event = await nextEvent(me.id).catch(() => null);
  const crew = people.filter((p) => p.id !== me.id && (p.role === "teen" || p.role === "kid" || p.role === "little"));
  const train = trainTile(athlete, me.slug, fitLeft);
  const homeworkCard = <HomeworkCard personId={me.id} today={hw.today} items={hw.items} none={hw.none} checkedBy={hw.checkedBy} />;
  const extras = [
    on.prizes ? { href: `/me/${me.slug}/prizes`, label: "Prize store" } : null,
    on.reading ? { href: `/read/${me.slug}`, label: "My books" } : null,
    on.mvscl ? { href: "/mvscl", label: "MVSCL" } : null,
    on.jarvis ? { href: "/jarvis", label: "Jarvis" } : null,
  ].filter((x) => x !== null);

  return (
    <main data-own-screen className="mx-auto flex h-dvh min-h-[640px] max-w-[520px] flex-col gap-3 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(18px,env(safe-area-inset-top))]">
      <CalendarPulse />
      <header className="flex flex-none items-center justify-between gap-3">
        <h1 className="display min-w-0 truncate text-[30px]">Hey, {me.displayName}</h1>
        <GlanceTile title="Me" label="Me: how I'm feeling and more" className="flex-none rounded-full" tile={<Avatar initials={me.initials} size={44} color={colorFor(me.id, people)} done={day.mood !== null} />}>
          <div className="mt-3 flex flex-col gap-4">
            {streak > 0 && <p className="text-[16px] font-bold">{streak}-day streak. Keep it going.</p>}
            <MoodTap personId={me.id} current={day.mood} answered={day.mood !== null} />
            {extras.length > 0 && (
              <ul>{extras.map((x) => <li key={x.href} className="border-t border-line first:border-0"><Link href={x.href} className="flex min-h-[52px] items-center justify-between text-[16px] font-bold">{x.label}<span aria-hidden className="text-muted">›</span></Link></li>)}</ul>
            )}
            <EnablePush />
          </div>
        </GlanceTile>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-[1.15fr_1.35fr_1fr_0.72fr] gap-3 [@media(max-height:720px)]:grid-rows-[0.95fr_1.5fr_1fr_0.7fr]">
        <GlanceTile
          title="Jobs"
          className={`${TILE} isolate col-span-2 justify-center overflow-hidden bg-pine text-[#f9faf6]`}
          tile={
            <span className="flex items-center gap-5">
              {theme ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={THEME_ART[theme]} alt="" aria-hidden className="absolute inset-y-0 right-0 -z-20 h-full w-[78%] object-cover object-[78%_100%]" />
                  <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,var(--color-pine)_34%,color-mix(in_srgb,var(--color-pine)_84%,transparent)_54%,transparent_84%)]" />
                </>
              ) : (
                <span aria-hidden className="absolute -right-10 -top-10 -z-10 h-36 w-36 rounded-full border border-dashed border-volt/30" />
              )}
              <JobRing done={jobs.done} total={jobs.total} />
              <span className={`min-w-0 flex-1 ${theme ? "pr-[26%]" : ""}`}>
                <span className="eyebrow block !text-volt">Jobs</span>
                <span className="display mt-1.5 block text-[26px]">{jobs.total === 0 ? "None today" : left === 0 ? "All done" : `${left} to go`}</span>
                <span className="mt-1.5 line-clamp-2 text-[15px] leading-snug text-white/75">{jobs.next ? `Next: ${jobs.next.title}` : clear ? "Gigs are open." : "Training is all that's left."}</span>
              </span>
            </span>
          }
        >
          {groups.length === 0 && <p className="py-4 text-[16px] text-muted">Nothing on your list today.</p>}
          {groups.map((g) => (
            <section key={g.part} className="mt-3">
              <h3 className="eyebrow">{g.label}</h3>
              <ul>
                {g.items.map((i) => i.id.startsWith("hw:") ? <div key={i.id} className="contents">{homeworkCard}</div> : <TaskRow key={i.id} id={i.id} title={i.title} done={i.done} theme={theme} points={i.points} />)}
              </ul>
            </section>
          ))}
        </GlanceTile>

        <section className={PLAIN}>
          <Link href={train.href} className="absolute inset-0 rounded-card" aria-label={`Training: ${train.title}`} />
          <span className="eyebrow">Train</span>
          <span className="display mt-2 line-clamp-2 flex-none text-[24px]">{train.title}</span>
          <span className="mt-auto text-[15px] font-semibold">{train.sub}</span>
          {train.start && <Link href={train.start} className="relative mt-2 rounded-btn bg-volt py-3 text-center text-[15px] font-extrabold text-onvolt active:scale-[0.98]">Start</Link>}
        </section>

        <Link href="/calendar" className={`${PLAIN} transition active:scale-[0.98]`}>
          <span className="eyebrow">Next up</span>
          <span className="display mt-2 line-clamp-3 flex-none text-[22px] [@media(max-height:720px)]:line-clamp-2">{event ? event.title : "Nothing planned"}</span>
          <span className="mt-auto text-[16px] font-bold">{event ? event.when : "Open calendar"}</span>
          {event && event.more > 0 && <span className="text-[14px] text-muted">+{event.more} more {event.day}</span>}
        </Link>

        <GlanceTile
          title="Gigs"
          className={PLAIN}
          tile={
            <>
              <span className="eyebrow">Gig money</span>
              <span className="display mt-2 text-[32px]">{dollars(money.total)}</span>
              <span className="mt-auto text-[14px] text-muted">{gigs.mine.length ? `${gigs.mine.length} going` : gigs.open.length ? `${gigs.open.length} ${gigs.open.length === 1 ? "gig" : "gigs"} open` : "No gigs right now"}</span>
            </>
          }
        >
          {!clear && gigs.open.length > 0 && <p className="mt-1 text-[15px] text-muted">These open up after today&apos;s jobs.</p>}
          {gigs.mine.length + gigs.open.length === 0 ? (
            <p className="py-3 text-[15px] text-muted">No gigs right now. Ask Mom or Dad what needs doing.</p>
          ) : (
            <ul className="mt-2">
              {gigs.mine.map((g) => <GigRow key={g.id} gig={g} personId={me.id} mode={g.status === "done" ? "waiting" : "mine"} points={gigs.points.get(g.id) ?? 0} />)}
              {gigs.open.map((g) => <GigRow key={g.id} gig={g} personId={me.id} mode={clear ? "open" : "locked"} points={gigs.points.get(g.id) ?? 0} />)}
            </ul>
          )}
          <h3 className="eyebrow mt-5">Earned so far: {dollars(money.total)}</h3>
          {money.recent.length === 0 && <p className="mt-1.5 text-[15px] text-muted">Finish a gig with a $ on it and it adds up here.</p>}
          <ul>
            {money.recent.map((e) => (
              <li key={`${e.at}-${e.title}`} className="flex justify-between gap-3 border-t border-line py-2.5 text-[15px] first:border-0">
                <span className="min-w-0 truncate font-semibold">{e.title}</span>
                <span className="flex-none font-extrabold">+{dollars(e.cents)}</span>
              </li>
            ))}
          </ul>
        </GlanceTile>

        <GlanceTile title="Goals" className={GOAL} tile={<GoalFace goal={goal} family={familyGoal} />}>
          {goal ? (
            <GoalLine title={goal.goal.reward ?? goal.goal.title} who="My goal" points={goal.goal.targetPoints ? goal.points : null} target={goal.goal.targetPoints} />
          ) : (
            <p className="mt-2 text-[16px] text-muted">You don&apos;t have your own goal yet. Think of something you want to earn, then set it up with Mom or Dad.</p>
          )}
          {familyGoal && <GoalLine title={familyGoal.title} who="Our family goal" points={familyGoal.points} target={familyGoal.target} />}
        </GlanceTile>

        <GlanceTile
          title="School"
          className={`${PLAIN} justify-center`}
          tile={<><span className="text-[18px] font-extrabold">School</span><span className="text-[14px] text-muted">{schoolLine(school, openHw)}</span></>}
        >
          <ul className="mt-1">{homeworkCard}</ul>
          {school && <Link href={`/school/${me.slug}`} className="mt-4 flex min-h-[54px] items-center justify-center rounded-btn bg-volt text-[16px] font-extrabold text-onvolt">See my classes and what&apos;s due</Link>}
          <a href={SCHOOL_URL} target="_blank" rel="noreferrer" className={`flex min-h-[54px] items-center justify-center gap-2 rounded-btn text-[16px] font-extrabold ${school ? "mt-2.5 border border-line" : "mt-4 bg-volt text-onvolt"}`}>
            Open Campus <ExternalLink size={18} aria-hidden />
          </a>
        </GlanceTile>

        <Link href="/" className={`${PLAIN} justify-center transition active:scale-[0.98]`}>
          <span className="text-[18px] font-extrabold">Family</span>
          <span className="mt-1.5 flex pl-1.5" aria-hidden>
            {crew.slice(0, 5).map((p) => <span key={p.id} className="-ml-1.5 rounded-full bg-card p-[2px]"><Avatar initials={p.initials} size={26} color={colorFor(p.id, people)} /></span>)}
          </span>
        </Link>
      </div>
    </main>
  );
}

/** The one thing worth knowing: catching up first, then what's due, then the homework list. */
function schoolLine(school: SchoolGlance | null, openHw: number) {
  if (school?.missing) return `${school.missing} to catch up`;
  if (school?.due) return `${school.due} due this week`;
  if (openHw) return `${openHw} to finish`;
  return school ? "All caught up" : "Homework, Campus";
}

function JobRing({ done, total }: { done: number; total: number }) {
  const r = 44, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 104 104" className="h-[104px] w-[104px] flex-none [@media(max-height:720px)]:h-[84px] [@media(max-height:720px)]:w-[84px]" role="img" aria-label={`${done} of ${total} jobs done`}>
      <circle cx="52" cy="52" r={r} fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="12" />
      {done > 0 && <circle cx="52" cy="52" r={r} fill="none" stroke="var(--color-volt)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(c * done) / total} ${c}`} transform="rotate(-90 52 52)" />}
      <text x="52" y="61" textAnchor="middle" fill="#fff" className="display" fontSize="26">{done}/{total}</text>
    </svg>
  );
}

const Bar = ({ pct }: { pct: number }) => (
  <span className="block h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,#1f9e6e_20%,transparent)]" aria-hidden>
    <span className="block h-full rounded-full bg-[#1f9e6e]" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </span>
);

/** His own goal when there is one, otherwise the family's. */
function GoalFace({ goal, family }: { goal: Props["goal"]; family: Props["familyGoal"] }) {
  const target = goal ? goal.goal.targetPoints : family?.target ?? null;
  const points = goal ? goal.points : family?.points ?? 0;
  return (
    <>
      <span className="eyebrow">{goal ? "My goal" : family ? "Family goal" : "My goal"}</span>
      <span className="display mt-2 line-clamp-2 flex-none text-[20px] [@media(max-height:720px)]:line-clamp-1">{goal ? goal.goal.reward ?? goal.goal.title : family?.title ?? "Pick one"}</span>
      {target ? (
        <span className="mt-auto block">
          <span className="mb-1.5 block text-[14px] text-muted">{points >= target ? "You hit it" : `${num(target - points)} to go`}</span>
          <Bar pct={(points / target) * 100} />
        </span>
      ) : (
        <span className="mt-auto text-[14px] text-muted">{goal ? "Tap to see it" : "Nothing set yet"}</span>
      )}
    </>
  );
}

function GoalLine({ title, who, points, target }: { title: string; who: string; points: number | null; target: number | null }) {
  return (
    <section className="mt-4">
      <p className="eyebrow">{who}</p>
      <p className="display mt-1.5 text-[22px]">{title}</p>
      {points !== null && target ? (
        <div className="mt-3">
          <Bar pct={(points / target) * 100} />
          <p className="mt-2 text-[15px]"><b>{num(Math.min(points, target))} of {num(target)} points.</b> <span className="text-muted">Every job adds to it.</span></p>
        </div>
      ) : null}
    </section>
  );
}

function trainTile(a: Athlete | null, slug: string, fitLeft: number): { title: string; sub: string; href: string; start: string | null } {
  const href = `/train/${slug}`;
  const extra = fitLeft ? `${fitLeft} ${fitLeft === 1 ? "thing" : "things"} left` : null;
  if (!a) return { title: extra ? "Today's training" : "Training", sub: extra ?? "Open", href, start: null };
  const done = a.doneToday[0];
  if (done) return { title: done.title, sub: extra ?? "Done today", href, start: null };
  if (!a.next) return { title: "Week done", sub: extra ?? "Rest up", href, start: null };
  if (a.todayIsDay) return { title: a.next.title, sub: `${a.next.minutes} min`, href, start: a.program.gymStyle ? `${href}/${a.next.key}` : `${href}/today` };
  return { title: "Rest day", sub: extra ?? `Next: ${a.next.title}, ${a.next.day}`, href, start: null };
}

const clock = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(":00", "");

/** The next thing on the calendar that's his or the whole family's, today or tomorrow. */
async function nextEvent(personId: string) {
  const { now, events } = await upNextData();
  const today = denverDay(now);
  const tomorrow = addDays(today, 1);
  const dayOf = (e: (typeof events)[number]) => (e.start < now.toISOString() ? today : denverDay(e.start));
  const mine = events.filter((e) => (!e.end || Date.parse(e.end) > now.getTime()) && (e.people.length === 0 || e.people.includes(personId)));
  for (const d of [today, tomorrow]) {
    const list = mine.filter((e) => dayOf(e) === d);
    const e = list.find((x) => !x.allDay) ?? list[0];
    if (!e) continue;
    const time = e.allDay ? (d === today ? "Today" : "") : clock(e.start);
    return { title: e.title, when: d === today ? time : `Tomorrow${time ? `, ${time}` : ""}`, more: list.length - 1, day: d === today ? "today" : "tomorrow" };
  }
  return null;
}
