import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { doneForNow } from "@/app/actions";
import { Flame, GraduationCap, TentTree, Trophy } from "lucide-react";
import { Avatar, Card, colorFor, Puck, SectionHead, Shortcut, TONE } from "@/components/ui";
import { NextJob } from "./next-job";
import { canActFor } from "@/lib/acting";
import { currentPart, getDay } from "@/lib/board";
import { isOnceAWeek, nextUp } from "@/lib/jobs";
import { family } from "@/lib/family";
import { clearToEarn, streaks } from "@/lib/insights";
import { store } from "@/lib/store";
import { dollars, PART_LABEL, type DayItem, type Part } from "@/lib/types";
import { themeFor } from "@/lib/kid-themes";
import { familyGoalProgress, num } from "@/lib/goals";
import { prizes } from "@/lib/prizes";
import { features } from "@/lib/features";
import { schoolGlance } from "@/lib/school";
import { earnedTotals } from "@/lib/money";
import { GigRow } from "./gig-row";
import { MoodTap } from "./mood-tap";
import { loadPointsRow, PointsRow } from "./points-row";
import { TaskRow } from "./task-row";
import { AddFirstJob, DayPart } from "./day-part";
import { HomeworkCard } from "./homework-card";
import { homework } from "@/lib/homework";
import { todayISO } from "@/lib/dates";
import { TodayLine } from "@/components/training/today-card";
import { trainingToday } from "@/lib/training/today";
import { FitnessLine, TrainingCard } from "@/components/training/training-card";
import { athletes } from "@/lib/training/load";
import { MyBooksCard } from "@/components/reading/cards";
import { loadReading } from "@/lib/reading";
import { hasGames } from "@/lib/games/dinos";
import { hatches } from "@/lib/games/hatches";
import { trailFor } from "@/lib/games/trail";
import { Trail } from "./trail";
import { Glance } from "./glance";

/** Today's list in order. "Any time" jobs with set days are due today; once-a-week ones can wait. */
const GROUPS: { key: Part | "week"; label: string; has: (i: DayItem) => boolean }[] = [
  { key: "morning", label: PART_LABEL.morning, has: (i) => i.part === "morning" },
  { key: "afternoon", label: PART_LABEL.afternoon, has: (i) => i.part === "afternoon" },
  { key: "evening", label: PART_LABEL.evening, has: (i) => i.part === "evening" },
  { key: "weekly", label: "Any time today", has: (i) => i.part === "weekly" && !isOnceAWeek(i) },
  { key: "week", label: "This week", has: isOnceAWeek },
];

export default async function MyDay({ params, searchParams }: PageProps<"/me/[slug]">) {
  const { slug } = await params;
  // One parallel round for everything this screen needs; the access check still gates the render.
  const respP = store.responsibilities();
  const pointsP = features().then((f) => (f.prizes ? loadPointsRow() : ([new Map(), []] as Awaited<ReturnType<typeof loadPointsRow>>)));
  pointsP.catch(() => {});
  // Homework loads in the same round; it's only used when the day has a homework job.
  const hwToday = todayISO();
  const hwP = Promise.all([homework.items(hwToday), homework.days(hwToday)]);
  hwP.catch(() => {});
  const onP = features();
  const [day, , streakMap, goals, gigs, earned, athletesAll, goalPts, on, viewerMe, read, gigPts, schoolAll] = await Promise.all([
    getDay(slug),
    respP,
    streaks(respP),
    family.goals(),
    family.gigs(),
    family.earned(),
    athletes(),
    family.goalPoints(),
    onP,
    store.me(),
    onP.then((f) => (f.reading ? loadReading() : null)),
    prizes.gigPoints(),
    schoolGlance().catch(() => null),
  ]);
  if (!day) notFound();
  if (!(await canActFor(day.person.id))) redirect(`/who/${slug}`);
  const athlete = athletesAll.get(day.person.id) ?? null;
  // Only comes back for this kid's own phone and parents (the database decides).
  const atSchool = schoolAll?.get(day.person.id) ?? null;
  const streak = streakMap.get(day.person.id) ?? 0;
  const me = day.person;
  const hw = day.items.some((i) => i.id.startsWith("hw:"))
    ? await (async () => {
        const today = hwToday;
        const [items, days] = await hwP;
        const d = days.find((x) => x.personId === me.id && x.onDate === today);
        return { today, items: items.filter((i) => i.personId === me.id), none: Boolean(d?.noHomework), checkedBy: d?.checkedBy ?? null };
      })()
    : null;
  const now = currentPart();
  // Fitness lives on the training page. It isn't on this list, but the day isn't done without it.
  const chores = day.items.filter((i) => !i.fitness);
  const daily = chores.filter((i) => !isOnceAWeek(i));
  const choresDone = daily.filter((i) => i.done).length;
  // One workout for the day. A kid on the set-by-set Gym keeps the fuller card.
  const workout = athlete && !athlete.program.gymStyle ? trainingToday(athlete, day.items) : null;
  const fit = day.items.filter((i) => i.fitness);
  const fitLeft = fit.filter((i) => !i.done && !isOnceAWeek(i)).length;
  const groups = GROUPS.map((g) => ({ part: g.key, label: g.label, items: chores.filter(g.has) })).filter((g) => g.items.length);
  const left = day.total - day.done;
  const clear = clearToEarn(day.items);
  const myGoals = goals.filter((g) => g.personId === me.id);
  const goal = myGoals.find((g) => g.targetPoints) ?? myGoals[0];
  const pts = goal?.targetPoints ? goalPts.get(goal.id) ?? 0 : 0;
  const money = earnedTotals(earned).get(me.id) ?? 0;
  const myEarned = earned.filter((e) => e.personId === me.id).slice(0, 5);
  // Anyone can open a kid's page on the kitchen iPad, so today's mood only shows to that kid's own phone and parents.
  const seesMood = Boolean(viewerMe && (viewerMe.id === me.id || viewerMe.role === "parent"));
  // Parents can add a job right here from their own phone. The database doesn't let the kitchen iPad or the kids change jobs.
  const addFor = viewerMe?.role === "parent" && me.role !== "parent" ? { id: me.id, name: me.displayName } : null;
  const familyGoal = familyGoalProgress(goals, goalPts);
  const mine = gigs.filter((g) => g.claimedBy === me.id && (g.status === "claimed" || g.status === "done"));
  const open = gigs.filter((g) => g.status === "open" && (!g.forPerson || g.forPerson === me.id));

  // The little ones can't read a list yet, so their page is a trail of pictures. The list is behind its Grown-ups button.
  // Null until the hatch table exists.
  const myHatches = hasGames(me) && day.total > 0 ? await hatches(me.id) : null;
  const listView = (await searchParams).view === "list";
  if (myHatches && !listView) {
    const todays = myHatches.find((h) => h.onDate === hwToday)?.dino ?? null;
    return (
      <Trail
        personId={me.id}
        today={hwToday}
        base={`/me/${me.slug}`}
        trainHref={`/train/${me.slug}${workout ? "/today" : ""}`}
        stops={trailFor(me.id, hwToday, day.items)}
        hatched={left === 0 ? todays : null}
        buddy={todays ?? myHatches.at(-1)?.dino ?? null}
      />
    );
  }
  const people = await store.people();
  const color = colorFor(me.id, people);
  const theme = themeFor(me.slug);

  // A teen's own phone gets their own app: everything at a glance. Parents and the kitchen iPad keep the full page.
  if (me.role === "teen" && viewerMe?.id === me.id) {
    const [hwItems, hwDays] = await hwP;
    const hwDay = hwDays.find((x) => x.personId === me.id && x.onDate === hwToday);
    return (
      <Glance
        day={day}
        people={people}
        groups={groups}
        jobs={{ done: choresDone, total: daily.length, next: nextUp(chores, now) ?? null }}
        athlete={athlete}
        fitLeft={fit.filter((i) => !i.done && !isOnceAWeek(i) && !i.id.startsWith("tr:")).length}
        clear={clear}
        streak={streak}
        gigs={{ mine, open, points: gigPts }}
        money={{ total: money, recent: myEarned }}
        goal={goal ? { goal, points: pts } : null}
        familyGoal={familyGoal}
        homework={{ today: hwToday, items: hwItems.filter((i) => i.personId === me.id), none: Boolean(hwDay?.noHomework), checkedBy: hwDay?.checkedBy ?? null }}
        on={on}
        school={atSchool}
      />
    );
  }
  const nextItem =
    nextUp(day.items.filter((i) => !i.id.startsWith("hw:")), now);
  const goalLeft = goal?.targetPoints ? Math.max(0, goal.targetPoints - pts) : null;
  const train = nextItem?.fitness ? { href: `/train/${me.slug}${workout ? "/today" : ""}` } : null;
  const nextSub = train
    ? workout ? `${workout.title}, all in one go.` : `${fitLeft} ${fitLeft === 1 ? "thing" : "things"} left on your training page.`
    : nextItem
    ? isOnceAWeek(nextItem) ? "Any day this week" : `${PART_LABEL[nextItem.part]} · job ${choresDone + 1} of ${daily.length}`
    : clear
      ? `${fit.length ? "Jobs and training are" : "Every job's"} done. Pick a gig or take a break.`
      : "Homework's the last one. Open it below.";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-4 pb-10 pt-[max(20px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar initials={me.initials} size={46} color={color} done={left === 0} />
          <h1 className="display truncate text-[26px] sm:text-[30px]">Hey, {me.displayName}!</h1>
        </div>
        {myHatches ? (
          <Link href={`/me/${me.slug}`} className="flex-none whitespace-nowrap rounded-btn border border-line bg-card px-3 py-2.5 text-[13px] font-bold">Back to the trail</Link>
        ) : (
        <form action={doneForNow}>
          <button className="flex-none whitespace-nowrap rounded-btn border border-line bg-card px-3 py-2.5 text-[13px] font-bold">Done for now</button>
        </form>
        )}
      </header>
      {streak > 0 && (
        <p className="-mt-1 flex items-center gap-1.5 text-[14px] font-bold"><Flame size={16} className="text-[#e0664f]" aria-hidden /> {streak}-day streak</p>
      )}

      <NextJob id={train ? null : nextItem?.id ?? null} title={train ? "Time to train" : nextItem?.title ?? null} trainHref={train?.href ?? null} sub={nextSub} name={me.displayName} goalLeft={goalLeft} theme={theme} points={nextItem?.points ?? 1} />

      {/* iPhone: one column. iPad: jobs on the left, everything else beside them. */}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5">
        <div className="flex min-w-0 flex-col gap-4">
          <SectionHead title="Today's jobs" right={<span className="text-[15px] text-muted">{choresDone} of {daily.length} done</span>} />
          {groups.map(({ part, label, items }) => (
            <DayPart
              key={part}
              part={part}
              label={label}
              titles={items.map((i) => i.title)}
              done={items.filter((i) => i.done).length}
              isNow={part === now}
              startOpen={part === now || part === "weekly" || part === "week" || (part === "afternoon" && now === "evening") || (part === "morning" && items.some((i) => !i.done))}
              addFor={addFor}
              pillars={on.mvscl}
            >
              {items.map((i) =>
                i.id.startsWith("hw:") && hw ? (
                  <HomeworkCard key={i.id} personId={me.id} today={hw.today} items={hw.items} none={hw.none} checkedBy={hw.checkedBy} />
                ) : (
                  <TaskRow key={i.id} id={i.id} title={i.title} pillar={on.mvscl ? i.pillar : null} done={i.done} theme={theme} points={i.points} />
                ),
              )}
            </DayPart>
          ))}
          {atSchool && (
            <Shortcut
              href={`/school/${me.slug}`}
              icon={GraduationCap}
              tone={TONE.blue}
              title="School"
              sub={[atSchool.missing && `${atSchool.missing} to catch up`, atSchool.due && `${atSchool.due} due this week`].filter(Boolean).join(" · ") || "All caught up"}
            />
          )}
          {addFor && groups.length === 0 && <AddFirstJob addFor={addFor} pillars={on.mvscl} />}
          {workout ? <TodayLine today={workout} slug={me.slug} /> : athlete ? <TrainingCard a={athlete} slug={me.slug} fit={fit} /> : fit.length > 0 && <Card className="p-4"><span className="eyebrow">Training</span><FitnessLine fit={fit} slug={me.slug} /></Card>}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {goal?.targetPoints ? (
            <section className="rounded-card border border-[#1f9e6e]/25 bg-[color-mix(in_srgb,#1f9e6e_10%,var(--wos-card))] p-[18px]">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="eyebrow">{pts >= goal.targetPoints ? "Goal hit" : "My goal"}</p>
                  <h3 className="display mt-1 text-[22px]">{goal.reward ?? goal.title}</h3>
                </div>
                <Puck icon={Trophy} tone="#1f9e6e" size={48} />
              </div>
              <div className="mt-4 h-[10px] overflow-hidden rounded-full bg-[color-mix(in_srgb,#1f9e6e_18%,transparent)]">
                <div className="h-full rounded-full bg-[#1f9e6e]" style={{ width: `${Math.min(100, (pts / goal.targetPoints) * 100)}%` }} />
              </div>
              <div className="mt-2.5 flex items-baseline justify-between gap-3">
                <span className="text-[16px] font-bold">{Math.min(pts, goal.targetPoints)} of {goal.targetPoints} points</span>
                <span className="text-[14px] text-muted">{pts >= goal.targetPoints ? "Go tell Mom or Dad!" : `${goal.targetPoints - pts} to go`}</span>
              </div>
            </section>
          ) : goal ? (
            <Card className="p-[18px]">
              <p className="eyebrow">My goal</p>
              <h3 className="display mt-1 text-[22px]">{goal.title}</h3>
            </Card>
          ) : (
            <Card className="px-4 py-3.5 text-[15px] text-muted">No goal yet. Every job still counts: ask Mom or Dad to set one with you.</Card>
          )}

          {familyGoal && (
            <Card className="p-[18px]">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="eyebrow">Our family goal</p>
                  <h3 className="display mt-1 text-[20px]">{familyGoal.title}</h3>
                </div>
                <Puck icon={TentTree} tone={TONE.green} />
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-soft" aria-hidden>
                <div className="h-full rounded-full" style={{ width: `${familyGoal.pct}%`, background: TONE.green }} />
              </div>
              <p className="mt-2.5 text-[14px] text-muted">
                {familyGoal.full ? "All filled up. You earned it!" : <><b className="text-ink">{num(familyGoal.left)} points to go.</b> Every job you do adds its points.</>}
              </p>
            </Card>
          )}

          {read && <MyBooksCard person={me} books={read.books} tower={read.tower} people={people} />}

          <Card id="gigs" className="px-4 py-3.5">
            <div className="flex items-baseline justify-between">
              <h3 className="display text-[20px]">My gigs</h3>
              {!clear && open.length > 0 && <span className="text-xs font-bold text-muted">After today&apos;s jobs</span>}
            </div>
            {mine.length + open.length === 0 ? (
              <p className="py-3 text-sm text-muted">No gigs right now. Ask Mom or Dad what needs doing.</p>
            ) : (
              <ul>
                {mine.map((g) => (
                  <GigRow key={g.id} gig={g} personId={me.id} mode={g.status === "done" ? "waiting" : "mine"} points={gigPts.get(g.id) ?? 0} />
                ))}
                {open.map((g) => (
                  <GigRow key={g.id} gig={g} personId={me.id} mode={clear ? "open" : "locked"} points={gigPts.get(g.id) ?? 0} />
                ))}
              </ul>
            )}
          </Card>

          <Card className="px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="display text-[20px]">My money</h3>
                <p className="text-[13px] text-muted">Earned from gigs</p>
              </div>
              <p className="flex-none text-[30px] font-extrabold leading-none">{dollars(money)}</p>
            </div>
            {myEarned.length > 0 ? (
              <ul className="mt-3">
                {myEarned.map((e) => (
                  <li key={`${e.at}-${e.title}`} className="flex justify-between gap-3 border-t border-line py-2.5 text-[14px]">
                    <span className="min-w-0 truncate font-semibold">{e.title}</span>
                    <span className="flex-none font-extrabold">+{dollars(e.cents)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[14px] text-muted">Finish a gig with a $ on it and it adds up here.</p>
            )}
          </Card>

          {on.prizes && <PointsRow personId={me.id} slug={me.slug} data={pointsP} />}

          <MoodTap personId={me.id} current={seesMood ? day.mood : null} answered={day.mood !== null} />

          {me.hasPin && (on.jarvis || on.mvscl) && (
            <Link href={`/me/${me.slug}/pin`} className="text-center text-[12px] font-bold uppercase tracking-wide text-muted">Change my PIN</Link>
          )}
        </div>
      </div>
    </main>
  );
}
