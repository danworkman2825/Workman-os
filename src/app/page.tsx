import Link from "next/link";
import { TodayCalendar, upNextData } from "@/components/calendar/up-next";
import { ChevronRight, CircleCheck, Clock3, Shuffle, TentTree, Timer, Zap } from "lucide-react";
import { Avatar, Card, colorFor, SectionHead, Segments, Shortcut, TONE, Wordmark } from "@/components/ui";
import { currentPart, getDays } from "@/lib/board";
import { hourNow, TZ, weekStartISO } from "@/lib/dates";
import { nextUp } from "@/lib/jobs";
import { family } from "@/lib/family";
import { pillarWeek } from "@/lib/insights";
import { isDemo, store } from "@/lib/store";
import { dollars, PILLAR_LABEL, PILLAR_LETTER, PILLARS } from "@/lib/types";
import { KitchenTraining } from "@/components/training/training-card";
import { athletes } from "@/lib/training/load";
import { KitchenReading, KitchenShelves } from "@/components/reading/cards";
import { loadReading } from "@/lib/reading";
import { draftDue, draftInfo } from "@/lib/draft";
import { features } from "@/lib/features";
import { familyGoalProgress, num } from "@/lib/goals";

function greeting() {
  const h = hourNow();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function KitchenBoard() {
  // Everything in one parallel round: the MVSCL bars start as soon as the jobs list arrives.
  void upNextData().catch(() => {}); // starts the calendar card's queries now; the card reads the same result
  const respP = store.responsibilities();
  // Switched-off features don't load at all.
  const onP = features();
  const [days, goals, gigs, training, goalPts, on, week, note, read, draft] = await Promise.all([
    getDays(),
    family.goals(),
    family.gigs(),
    athletes(),
    family.goalPoints(),
    onP,
    onP.then((f) => (f.mvscl ? pillarWeek(respP) : null)),
    onP.then((f) => (f.faith ? family.weeklyNote(weekStartISO()) : null)),
    onP.then((f) => (f.reading ? loadReading() : null)),
    draftInfo(),
  ]);
  const trainingRows = days
    .filter((d) => training.has(d.person.id))
    .map((d) => ({ slug: d.person.slug, name: d.person.displayName, initials: d.person.initials, a: training.get(d.person.id)! }));
  const crew = days.filter((d) => d.hasJobs || d.total > 0);
  const part = currentPart();
  const familyGoal = familyGoalProgress(goals, goalPts);
  const openGigs = gigs.filter((g) => g.status === "open");
  const nowTime = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date());

  const weakest = week ? [...PILLARS].filter((p) => week[p].due > 0).sort((a, b) => week[a].done / week[a].due - week[b].done / week[b].due)[0] : null;

  const everyone = days.map((d) => d.person);
  const jobsDone = crew.reduce((n, d) => n + d.done, 0);
  const jobsTotal = crew.reduce((n, d) => n + d.total, 0);
  const allDone = jobsTotal > 0 && jobsDone === jobsTotal;
  const trainingToday = trainingRows.filter((r) => r.a.todayIsDay && r.a.next).length;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1240px] flex-col gap-5 px-4 pb-8 pt-[max(20px,env(safe-area-inset-top))] md:px-8">
      <header className="flex items-center justify-between gap-3">
        <Wordmark />
        <span className="flex items-center gap-1.5 text-[15px] font-bold">
          <Clock3 size={17} aria-hidden />
          {nowTime}
          {isDemo && <span className="eyebrow ml-2">Demo</span>}
        </span>
      </header>

      {/* A hello and the whole family's progress lead the board, with the valley art on the right. */}
      <section className="relative isolate overflow-hidden rounded-[22px] bg-pine text-[#f9faf6]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/valley.svg" alt="" aria-hidden className="absolute bottom-0 right-0 -z-20 h-[68%] w-full max-w-none object-cover object-right-bottom md:h-full md:w-[62%]" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#112524_0%,#112524_46%,#11252499_60%,#11252400_78%)] md:bg-[linear-gradient(90deg,#112524_0%,#112524_40%,#11252499_58%,#11252400_80%)]" />
        <div className="p-5 pb-24 md:max-w-[56%] md:px-7 md:py-8">
          <h1 className="display text-[28px] md:text-[36px]">{allDone ? "You did it, team!" : `${greeting()}, team!`}</h1>
          {jobsTotal > 0 && (
            <div className="mt-4">
              <div className="mb-2 flex items-baseline justify-between gap-3 text-[15px]">
                <span className="font-medium">Family progress</span>
                <b className="text-volt">{jobsDone} of {jobsTotal} jobs done</b>
              </div>
              <Segments done={jobsDone} total={jobsTotal} color="#D4FF3A" track="rgba(255,255,255,0.16)" height={10} />
            </div>
          )}
        </div>
      </section>

      {/* Today's calendar sits right under it, full width. */}
      <TodayCalendar />

      {/* Phones read top to bottom: crew, training, shortcuts. Wide screens put the last two on the right. */}
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.78fr)]">
        <section aria-label="Our crew" className="flex min-w-0 flex-col gap-3">
          <SectionHead title="Our crew" right={<span className="hidden text-[14px] text-muted sm:inline">Tap your card to check off jobs</span>} />
          <div className="flex flex-col gap-3">
            {crew.map(({ person, items, done, total }) => {
              const left = total - done;
              const color = colorFor(person.id, everyone);
              const goal = goals.find((g) => g.personId === person.id && g.targetPoints);
              const pts = goal ? Math.min(goalPts.get(goal.id) ?? 0, goal.targetPoints!) : 0;
              const next = nextUp(items, part);
              return (
                <Link key={person.id} href={`/me/${person.slug}`} className="flex min-w-0 items-center gap-3.5 rounded-card border border-line bg-card p-4 transition active:scale-[0.99] md:gap-4 md:px-5">
                  <Avatar initials={person.initials} size={54} color={color} done={left === 0} />
                  <span className="flex min-w-0 flex-1 flex-col gap-2">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="display min-w-0 truncate text-[22px]">{person.displayName}</span>
                      <span className={`flex flex-none items-center gap-1 text-[14px] ${left === 0 ? "font-bold text-[#1f9e6e]" : "text-muted"}`}>
                        {left === 0 ? <><CircleCheck size={15} aria-hidden /> {total ? "All done" : "No jobs today"}</> : `${done} of ${total} done`}
                        {goal && <span className="hidden text-muted sm:inline">{" · "}{pts >= goal.targetPoints! ? "goal hit" : `${pts}/${goal.targetPoints} pts`}</span>}
                      </span>
                    </span>
                    <Segments done={done} total={total} color={color} />
                    {left === 0 ? (
                      <span className="flex items-center gap-1.5 text-[15px] font-bold text-[#1f9e6e]"><Zap size={17} aria-hidden /> Clear to earn</span>
                    ) : (
                      <span className="flex min-w-0 items-baseline gap-2 text-[15px]">
                        <span className="text-muted">Next</span>
                        <span className="min-w-0 truncate font-bold">{next?.fitness ? `Training: ${next.title}` : next?.title}</span>
                      </span>
                    )}
                  </span>
                  <ChevronRight size={20} className="flex-none text-muted" aria-hidden />
                </Link>
              );
            })}
          </div>
        </section>

        <aside className="flex min-w-0 flex-col gap-4">
          <KitchenTraining rows={trainingRows} />
          {read && <KitchenReading books={read.books} logs={read.logs} trail={read.trail} people={everyone} />}
          <section aria-label="Shortcuts" className="grid grid-cols-1 content-start gap-3 md:grid-cols-3 lg:grid-cols-1">
            {draftDue(draft) && (
              <Shortcut href="/draft" icon={Shuffle} tone={TONE.coral} title="Draft day" sub={draft.lastOn ? "Time to trade house jobs" : "Hand out the house jobs together"} className="md:col-span-3 lg:col-span-1" />
            )}
            {familyGoal && (
              <Shortcut
                href="/gigs"
                icon={TentTree}
                tone={TONE.green}
                title={familyGoal.title}
                sub={familyGoal.full ? "All filled up. You earned it!" : `${num(familyGoal.points)} of ${num(familyGoal.target)} points · ${num(familyGoal.left)} to go`}
                pct={familyGoal.pct}
              />
            )}
            <Shortcut
              href="/gigs"
              icon={Zap}
              tone={TONE.amber}
              title="Open gigs"
              sub={openGigs.length === 0 ? "None right now" : `${openGigs.length} way${openGigs.length === 1 ? "" : "s"} to earn${openGigs.some((g) => g.payCents) ? ` · up to ${dollars(Math.max(...openGigs.map((g) => g.payCents ?? 0)))}` : ""}`}
            />
            <Shortcut
              href="/training"
              icon={Timer}
              tone={TONE.violet}
              title="Training"
              sub={trainingRows.length ? (trainingToday ? `${trainingToday} session${trainingToday === 1 ? "" : "s"} today` : "Rest day for everyone") : "Plans for the kids"}
            />
          </section>
        </aside>
      </div>


      {read && <KitchenShelves books={read.books} logs={read.logs} people={everyone} />}

      {(week || on.faith) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {week && (
            <Card className="px-[18px] py-4">
              <div className="flex justify-between">
                <h2 className="display text-[20px]">MVSCL this week</h2>
                <span className="text-xs font-bold text-muted">Family</span>
              </div>
              <div className="mt-2.5 grid grid-cols-5">
                {PILLARS.map((p) => {
                  const pct = week[p].due ? Math.round((week[p].done / week[p].due) * 100) : 0;
                  return (
                    <div key={p} className="text-center" title={`${PILLAR_LABEL[p]}: ${week[p].done} of ${week[p].due}`}>
                      <p className="display text-[18px]">{PILLAR_LETTER[p]}</p>
                      <div className="relative mx-auto mt-1.5 h-14 w-4 overflow-hidden rounded bg-soft">
                        <i className="absolute inset-x-0 bottom-0 bg-ink" style={{ height: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {weakest && <p className="mt-2.5 text-[13px] text-muted">{PILLAR_LABEL[weakest]} needs the most love this week.</p>}
            </Card>
          )}
          {on.faith && (
            <Card className="px-[18px] py-4">
              <h2 className="display text-[20px]">Come, Follow Me</h2>
              {note ? (
                <>
                  <p className="mt-2 text-base font-bold leading-snug">{note.heading}</p>
                  {note.body && <p className="mt-1.5 text-[14px] text-muted">{note.body}</p>}
                </>
              ) : (
                <p className="mt-2 text-sm text-muted">This week&apos;s lesson goes here. Add it from the Parents page on your phone.</p>
              )}
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
