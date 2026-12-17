import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { doneForNow } from "@/app/actions";
import { Avatar, Card, InkCard, VoltBar } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { currentPart, getDay } from "@/lib/board";
import { family } from "@/lib/family";
import { clearToEarn, streaks } from "@/lib/insights";
import { store } from "@/lib/store";
import { dollars, JAR_LABEL, JAR_NOTE, JARS, PART_LABEL, type Part } from "@/lib/types";
import { features } from "@/lib/features";
import { PaycheckCard } from "./paycheck-card";
import { groupLines, lineLabel } from "@/lib/money";
import { GigRow } from "./gig-row";
import { MoodTap } from "./mood-tap";
import { loadPointsRow, PointsRow } from "./points-row";
import { TaskRow } from "./task-row";
import { HomeworkCard } from "./homework-card";
import { homework } from "@/lib/homework";
import { todayISO } from "@/lib/dates";
import { TrainingCard } from "@/components/training/training-card";
import { athletes } from "@/lib/training/load";
import { MyReadingCard } from "@/components/reading/cards";
import { reading } from "@/lib/reading";

const ORDER: Part[] = ["morning", "afternoon", "evening", "weekly"];

export default async function MyDay({ params }: PageProps<"/me/[slug]">) {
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
  const [day, , streakMap, goals, gigs, balances, athletesAll, goalPts, on, viewerMe, lines, books, readLogs] = await Promise.all([
    getDay(slug),
    respP,
    streaks(respP),
    family.goals(),
    family.gigs(),
    family.balances(),
    athletes(),
    family.goalPoints(),
    onP,
    store.me(),
    family.ledger(60).catch(() => []),
    onP.then((f) => (f.reading ? reading.books() : [])),
    onP.then((f) => (f.reading ? reading.logs("2000-01-01") : [])),
  ]);
  if (!day) notFound();
  if (!(await canActFor(day.person.id))) redirect(`/who/${slug}`);
  const athlete = athletesAll.get(day.person.id) ?? null;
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
  const groups = ORDER.map((part) => ({ part, items: day.items.filter((i) => i.part === part) })).filter((g) => g.items.length);
  const left = day.total - day.done;
  const clear = clearToEarn(day.items);
  const myGoals = goals.filter((g) => g.personId === me.id);
  const goal = myGoals.find((g) => g.targetPoints) ?? myGoals[0];
  const pts = goal?.targetPoints ? goalPts.get(goal.id) ?? 0 : 0;
  const money = balances.get(me.id) ?? { tithing: 0, fun: 0, save: 0, stuff: 0 };
  const myLines = groupLines(lines.filter((l) => l.personId === me.id)).slice(0, 4);
  // A paycheck is logged from your own phone (or by Mom or Dad).
  const canLogPay = me.role === "teen" && viewerMe && (viewerMe.id === me.id || viewerMe.role === "parent");
  const familyGoal = goals.find((g) => g.personId === null);
  const mine = gigs.filter((g) => g.claimedBy === me.id && (g.status === "claimed" || g.status === "done"));
  const open = gigs.filter((g) => g.status === "open" && (!g.forPerson || g.forPerson === me.id));

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-3.5 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar initials={me.initials} size={44} done={left === 0} />
          <h1 className="display text-[32px]">Hey {me.displayName}</h1>
        </div>
        {streak > 0 && (
          <span className="rounded-full bg-volt px-3 py-1 text-xs font-extrabold text-onvolt">{streak}-day streak</span>
        )}
      </header>
      <p className="-mt-1 text-sm font-semibold text-muted">
        {left === 0 ? "Every job done. You're clear to earn." : clear ? `${left} left today. Gigs are open.` : `${left} left. Each one is a point. Finish what's due, then gigs open up.`}
      </p>

      {goal?.targetPoints ? (
        <InkCard className="p-[18px]">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">{pts >= goal.targetPoints ? "Goal hit" : "My goal"}</p>
              <p className="display mt-1 text-[24px]">{goal.reward ?? goal.title}</p>
            </div>
            <div className="flex-none text-right">
              <p className="display text-[34px]">{Math.min(pts, goal.targetPoints)}</p>
              <p className="text-[12px] text-[#D6D7D9]">of {goal.targetPoints} pts</p>
            </div>
          </div>
          <div className="mt-3"><VoltBar pct={(pts / goal.targetPoints) * 100} /></div>
          <p className="mt-2.5 text-[13px] text-[#D6D7D9]">
            {pts >= goal.targetPoints ? "You did it. Go tell Mom or Dad." : `Every job you check off is a point. ${goal.targetPoints - pts} to go.`}
          </p>
        </InkCard>
      ) : goal ? (
        <InkCard className="p-[18px]">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">My goal</p>
          <p className="display mt-1 text-[24px]">{goal.title}</p>
        </InkCard>
      ) : (
        <Card className="px-4 py-3 text-sm font-semibold text-muted">No goal yet. Every job still counts: ask Mom or Dad to set one with you.</Card>
      )}

      {groups.map(({ part, items }) => {
        const open = part === now || part === "weekly" || (part === "morning" && items.some((i) => !i.done));
        const doneCount = items.filter((i) => i.done).length;
        if (!open)
          return (
            <Card key={part} className="flex items-center justify-between px-4 py-3">
              <span className="eyebrow">{PART_LABEL[part]}</span>
              <span className="text-sm font-bold text-muted">
                {doneCount === items.length ? "All done" : now === "morning" && part === "evening" ? `${items.length} jobs tonight` : `${doneCount} of ${items.length}`}
              </span>
            </Card>
          );
        return (
          <Card key={part} className="px-4 py-1">
            <div className="flex items-baseline justify-between pt-3">
              <span className="eyebrow">{PART_LABEL[part]}</span>
              {part === now && <span className="rounded-[6px] bg-volt px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-onvolt">Now</span>}
            </div>
            <ul>
              {items.map((i) =>
                i.id.startsWith("hw:") && hw ? (
                  <HomeworkCard key={i.id} personId={me.id} today={hw.today} items={hw.items} none={hw.none} checkedBy={hw.checkedBy} />
                ) : (
                  <TaskRow key={i.id} id={i.id} title={i.title} pillar={on.mvscl ? i.pillar : null} done={i.done} />
                ),
              )}
            </ul>
          </Card>
        );
      })}

      {on.reading && <MyReadingCard person={me} books={books} logs={readLogs} />}

      {athlete && <TrainingCard a={athlete} slug={me.slug} />}

      <Card className="px-4 py-3">
        <div className="flex items-baseline justify-between">
          <span className="eyebrow">Gigs · real money</span>
          {!clear && open.length > 0 && <span className="text-xs font-bold text-muted">After today&apos;s jobs</span>}
        </div>
        {mine.length + open.length === 0 ? (
          <p className="py-3 text-sm text-muted">No gigs right now. Ask Mom or Dad what needs doing.</p>
        ) : (
          <ul>
            {mine.map((g) => (
              <GigRow key={g.id} gig={g} personId={me.id} mode={g.status === "done" ? "waiting" : "mine"} toGoal={g.goalId && familyGoal?.id === g.goalId ? familyGoal.title : null} />
            ))}
            {open.map((g) => (
              <GigRow key={g.id} gig={g} personId={me.id} mode={clear ? "open" : "locked"} toGoal={g.goalId && familyGoal?.id === g.goalId ? familyGoal.title : null} />
            ))}
          </ul>
        )}
      </Card>

      <Card className="px-4 py-3">
        <div className="flex items-baseline justify-between">
          <span className="eyebrow">My money</span>
          {money.tithing > 0 && <span className="text-xs font-bold text-muted">Tithing paid {dollars(money.tithing)}</span>}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {JARS.map((b) => (
            <div key={b} className={`rounded-[10px] p-3 ${b === "stuff" ? "bg-volt text-onvolt" : "bg-soft"}`}>
              <p className="text-[11px] font-bold uppercase tracking-wide">{JAR_LABEL[b]}</p>
              <p className="text-xl font-extrabold">{dollars(money[b])}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">{JAR_NOTE.stuff}</p>
        {myLines.length > 0 && (
          <ul className="mt-2">
            {myLines.map((l, i) => (
              <li key={i} className="flex justify-between gap-3 border-t border-line py-2 text-[13px]">
                <span className="min-w-0 truncate font-semibold">{l.note}</span>
                <span className="flex-none text-right font-extrabold">{lineLabel(l)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {canLogPay && <PaycheckCard personId={me.id} name={me.displayName} />}

      {on.prizes && <PointsRow personId={me.id} slug={me.slug} data={pointsP} />}

      <MoodTap personId={me.id} current={day.mood} />

      {me.hasPin && (
        <Link href={`/me/${me.slug}/pin`} className="text-center text-[12px] font-bold uppercase tracking-wide text-muted">Change my PIN</Link>
      )}

      <form action={doneForNow} className="mt-1">
        <button className="w-full rounded-btn bg-inv py-4 text-base font-black uppercase italic text-oninv">Done for now</button>
      </form>
    </main>
  );
}
