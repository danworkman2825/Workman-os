import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { doneForNow } from "@/app/actions";
import { Avatar, Card, InkCard, VoltBar } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { currentPart, getDay } from "@/lib/board";
import { family } from "@/lib/family";
import { clearToEarn, streaks } from "@/lib/insights";
import { store } from "@/lib/store";
import { dollars, PART_LABEL, PILLAR_LABEL, type Part } from "@/lib/types";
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
import { NotesStrip } from "@/components/notes";
import { notes as boardNotes } from "@/lib/notes";

const ORDER: Part[] = ["morning", "afternoon", "evening", "weekly"];

export default async function MyDay({ params }: PageProps<"/me/[slug]">) {
  const { slug } = await params;
  // One parallel round for everything this screen needs; the access check still gates the render.
  const respP = store.responsibilities();
  const pointsP = loadPointsRow();
  pointsP.catch(() => {});
  const [day, , streakMap, goals, gigs, balances, athletesAll, books, readLogs, notesNow, people] = await Promise.all([
    getDay(slug),
    respP,
    streaks(respP),
    family.goals(),
    family.gigs(),
    family.balances(),
    athletes(),
    reading.books(),
    reading.logs("2000-01-01"),
    boardNotes.active(),
    store.people(),
  ]);
  if (!day) notFound();
  if (!(await canActFor(day.person.id))) redirect(`/who/${slug}`);
  const athlete = athletesAll.get(day.person.id) ?? null;
  const streak = streakMap.get(day.person.id) ?? 0;
  const me = day.person;
  const hw = day.items.some((i) => i.id.startsWith("hw:"))
    ? await (async () => {
        const today = todayISO();
        const [items, days] = await Promise.all([homework.items(today), homework.days(today)]);
        const d = days.find((x) => x.personId === me.id && x.onDate === today);
        return { today, items: items.filter((i) => i.personId === me.id), none: Boolean(d?.noHomework), checkedBy: d?.checkedBy ?? null };
      })()
    : null;
  const now = currentPart();
  const groups = ORDER.map((part) => ({ part, items: day.items.filter((i) => i.part === part) })).filter((g) => g.items.length);
  const left = day.total - day.done;
  const clear = clearToEarn(day.items);
  const goal = goals.find((g) => g.personId === me.id);
  const money = balances.get(me.id) ?? { spend: 0, save: 0, tithing: 0 };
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
        {left === 0 ? "Every job done. You're clear to earn." : clear ? `${left} left today. You're clear to earn now.` : `${left} left. Finish what's due, then gigs open up.`}
      </p>

      <NotesStrip notes={notesNow} people={people} me={me} />

      {goal && (
        <InkCard className="flex items-center gap-4 p-[18px]">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">
              My goal{goal.pillar ? ` · ${PILLAR_LABEL[goal.pillar]}` : ""}
            </p>
            <p className="display mt-1 text-[24px]">{goal.title}</p>
            {goal.targetCents ? (
              <>
                <p className="mt-1 text-[13px] text-[#D6D7D9]">
                  {dollars(goal.savedCents)} of {dollars(goal.targetCents)}
                </p>
                <div className="mt-2.5"><VoltBar pct={(goal.savedCents / goal.targetCents) * 100} /></div>
              </>
            ) : goal.targetCount ? (
              <>
                <p className="mt-1 text-[13px] text-[#D6D7D9]">
                  Best {goal.bestCount ?? 0}. Goal {goal.targetCount}.
                </p>
                <div className="mt-2.5"><VoltBar pct={((goal.bestCount ?? 0) / goal.targetCount) * 100} /></div>
              </>
            ) : null}
          </div>
        </InkCard>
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
                  <TaskRow key={i.id} id={i.id} title={i.title} pillar={i.pillar} done={i.done} />
                ),
              )}
            </ul>
          </Card>
        );
      })}

      <MyReadingCard person={me} books={books} logs={readLogs} />

      {athlete && <TrainingCard a={athlete} slug={me.slug} />}

      <Card className="px-4 py-3">
        <div className="flex items-baseline justify-between">
          <span className="eyebrow">Gigs</span>
          {!clear && open.length > 0 && <span className="text-xs font-bold text-muted">Opens when today&apos;s jobs are done</span>}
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

      <div className="grid grid-cols-3 gap-2">
        {(["spend", "save", "tithing"] as const).map((b) => (
          <Card key={b} className="p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{b === "spend" ? "Spend" : b === "save" ? "Save" : "Tithing"}</p>
            <p className="text-xl font-extrabold">{dollars(money[b])}</p>
          </Card>
        ))}
      </div>

      <PointsRow personId={me.id} slug={me.slug} data={pointsP} />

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
