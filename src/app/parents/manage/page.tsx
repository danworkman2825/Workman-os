import Link from "next/link";
import { redirect } from "next/navigation";
import { addGig, addToGoal, removeGig, saveGoal, setWeeklyNote } from "@/app/actions";
import { prizes } from "@/lib/prizes";
import { loadPrizesCard, PinsCard, PrizesCard } from "../prizes-card";
import { HomeworkParents, loadHomeworkParents } from "../homework-card";
import { ReadingParents } from "../reading-card";
import { loadReading } from "@/lib/reading";
import { Card, VoltBar } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { weekStartISO } from "@/lib/dates";
import { family } from "@/lib/family";
import { store } from "@/lib/store";
import { familyGoalProgress, num } from "@/lib/goals";
import { SubmitButton } from "@/components/submit-button";
import { goalReached } from "@/app/core-actions";
import { dollars } from "@/lib/types";
import { features } from "@/lib/features";
import { FeaturesCard, GoalsCard, MoneyCard } from "../core-cards";

const field = "rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold min-w-0";
const volt = "rounded-btn bg-volt px-4 py-2.5 text-sm font-black text-onvolt";

/**
 * Parents › Manage: the setup that changes once in a while (goals, jars, gigs, the family goal,
 * PINs, feature switches). Day-to-day actions live on /parents under Needs attention.
 */
export default async function Manage() {
  // Start the editor's data with the sign-in check (one round trip, not two). Row security still
  // limits what comes back, and nothing renders until the check passes.
  const onP = features();
  const peopleP = store.people();
  const dataP = Promise.all([
    store.responsibilities(),
    family.goals(),
    family.gigs(),
    family.balances(),
    onP.then((f) => (f.faith ? family.weeklyNote(weekStartISO()) : null)),
    prizes.gigPoints(),
    family.goalPoints(),
    peopleP.then((ps) => family.splits(ps.filter((p) => p.role !== "parent" && p.role !== "kitchen"))),
    family.ledger(40).catch(() => []),
    onP,
  ]);
  // Switched-off features don't load.
  const prizesP = onP.then((f) => (f.prizes ? loadPrizesCard() : null));
  const homeworkP = loadHomeworkParents();
  const readingP = onP.then((f) => (f.reading ? loadReading() : null));
  homeworkP.catch(() => {});
  readingP.catch(() => {});
  dataP.catch(() => {});
  prizesP.catch(() => {}); 
  const [people, parent] = await Promise.all([peopleP, currentParent()]);

  if (!parent) redirect("/parents");

  const [jobs, goals, gigs, balances, note, gigPts, goalPts, splits, lines, on] = await dataP;
  const kids = people.filter((p) => p.role !== "parent" && p.role !== "kitchen");
  const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? "Anyone";
  const goalRow = goals.find((g) => g.personId === null);
  const familyGoal = familyGoalProgress(goals, goalPts);
  const kidIds = new Set(kids.map((k) => k.id));
  const weekPoints = jobs.filter((j) => kidIds.has(j.personId)).reduce((n, j) => n + (j.days?.length ?? (j.part === "weekly" ? 1 : 7)), 0);
  const active = gigs.filter((g) => g.status === "open" || g.status === "claimed");

  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <header>
        <Link href="/parents" className="text-[14px] font-bold text-muted">← Parents</Link>
        <h1 className="display mt-2 text-[34px]">Manage</h1>
        <p className="mt-1 text-[15px] text-muted">Goals, jars, gigs and settings. The things you set once in a while.</p>
      </header>

      <HomeworkParents people={people} data={homeworkP} />

      <GoalsCard kids={kids} goals={goals} points={goalPts} />

      <MoneyCard kids={kids} balances={balances} splits={splits} lines={lines} />

      {/* Gigs */}
      <Card className="p-4">
        <p className="eyebrow">Gigs</p>
        <p className="mt-1 text-xs text-muted">Extra work beyond daily jobs. Pays money, points or both. Points count toward their goal and the family goal.</p>
        <ul className="mt-1">
          {active.map((g) => (
            <li key={g.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
              <span className="w-14 font-extrabold">{g.payCents ? dollars(g.payCents) : `${gigPts.get(g.id) ?? 0} pts`}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{g.title}</p>
                <p className="text-xs text-muted">
                  {g.status === "claimed" ? `${name(g.claimedBy)} is on it` : g.forPerson ? `For ${name(g.forPerson)}` : "Open to anyone"}
                  {g.dueLabel ? ` · ${g.dueLabel}` : ""}
                  {g.repeats ? " · posts again" : ""}
                  {g.payCents && gigPts.get(g.id) ? ` · +${gigPts.get(g.id)} pts` : ""}
                </p>
              </div>
              <form action={removeGig.bind(null, g.id)}>
                <button className="text-xs font-bold text-muted" aria-label={`Remove ${g.title}`}>Remove</button>
              </form>
            </li>
          ))}
        </ul>
        <Link href="/gigs/ideas" className="mt-3 flex min-h-11 items-center justify-center rounded-btn border border-ring text-[15px] font-bold">Pick from gig ideas</Link>
        <form action={addGig} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 md:grid-cols-6">
          <input name="title" required placeholder="New gig" className={`${field} col-span-2 md:col-span-2`} />
          <input name="pay" inputMode="decimal" placeholder="$ pay" className={field} />
          <input name="points" inputMode="numeric" placeholder="Points" className={field} />
          <select name="forPerson" className={field} aria-label="Who">
            <option value="">Anyone</option>
            {kids.filter((k) => k.role !== "kitchen").map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
          </select>
          <input type="hidden" name="pillar" value="legacy" />
          <input name="due" placeholder="When" className={field} />
          <button className={`${volt} col-span-2`}>Add gig</button>
        </form>
      </Card>

      {on.reading && <ReadingParentsSlot people={people} parent={parent} data={readingP} />}
      {on.prizes && <PrizesSlot people={people} data={prizesP} />}

      {/* Family goal */}
      <Card className="p-4">
        <div id="family-goal" className="flex items-baseline justify-between">
          <p className="eyebrow">Family goal</p>
          <span className="text-xs font-bold text-muted">Everyone&apos;s jobs fill it</span>
        </div>
        {familyGoal && (
          <div className="mt-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="display min-w-0 text-[24px]">{familyGoal.title}</p>
              <p className="flex-none font-extrabold">{num(familyGoal.points)} <span className="text-muted">of {num(familyGoal.target)} pts</span></p>
            </div>
            <div className="mt-2"><VoltBar pct={familyGoal.pct} dark={false} /></div>
            {familyGoal.full ? (
              <form action={goalReached.bind(null, familyGoal.id)} className="mt-3 flex items-center justify-between gap-3">
                <p className="text-sm font-bold">All filled up. Finish it to set the next one.</p>
                <SubmitButton pending="…" className={`${volt} flex-none`}>Finish goal</SubmitButton>
              </form>
            ) : (
              <form action={addToGoal} className="mt-3 flex gap-2">
                <input type="hidden" name="id" value={familyGoal.id} />
                <input name="amount" required inputMode="numeric" placeholder="Points" aria-label="Points to add" className={`${field} w-28`} />
                <SubmitButton pending="…" className="rounded-btn border border-line px-4 text-sm font-bold">Add points</SubmitButton>
              </form>
            )}
          </div>
        )}
        <form action={saveGoal} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
          {goalRow && <input type="hidden" name="id" value={goalRow.id} />}
          <input name="title" required maxLength={60} defaultValue={goalRow?.title} placeholder="Goal, like Spring break" aria-label="Goal" className={`${field} col-span-2`} />
          <input name="detail" maxLength={120} defaultValue={goalRow?.detail ?? ""} placeholder="One line about it" aria-label="One line about it" className={`${field} col-span-2`} />
          <label className="flex min-w-0 flex-col gap-1 text-xs font-bold text-muted">
            Points to fill it
            <input name="target" required inputMode="numeric" defaultValue={goalRow?.targetPoints ?? ""} placeholder="1000" className={`${field} text-ink`} />
          </label>
          {!goalRow && (
            <label className="flex min-w-0 flex-col gap-1 text-xs font-bold text-muted">
              Already in (optional)
              <input name="start" inputMode="numeric" placeholder="0" className={`${field} text-ink`} />
            </label>
          )}
          <input type="hidden" name="pillar" value="legacy" />
          <SubmitButton pending="Saving" className={`${volt} ${goalRow ? "self-end" : "col-span-2"}`}>{goalRow ? "Save" : "Set goal"}</SubmitButton>
        </form>
        <p className="mt-2 text-xs text-muted">1 point for every job anyone checks off, plus any points from gigs. It counts for their own goal too. All the kids&apos; jobs together are about {num(weekPoints)} points a week.</p>
      </Card>

      {/* Come, Follow Me */}
      {on.faith && (
      <Card className="p-4">
        <p className="eyebrow">Come, Follow Me this week</p>
        <form action={setWeeklyNote} className="mt-2 flex flex-col gap-2">
          <input name="heading" required defaultValue={note?.heading} placeholder="The verse or theme" className={field} />
          <textarea name="body" defaultValue={note?.body ?? ""} placeholder="What we'll do with it tonight" rows={2} className={field} />
          <button className={`${volt} self-start`}>Save</button>
        </form>
      </Card>
      )}

      <Link href="/parents/jobs" className="rounded-card border border-line bg-card p-4 text-sm font-extrabold">
        Daily jobs → <span className="font-medium text-muted">{jobs.length} jobs across {new Set(jobs.map((j) => j.personId)).size} kids</span>
      </Link>

      {(on.jarvis || on.mvscl) && <PinsCard people={people} />}

      <FeaturesCard on={on} />
    </main>
  );
}

async function ReadingParentsSlot({ people, parent, data }: { people: Parameters<typeof ReadingParents>[0]["people"]; parent: Parameters<typeof ReadingParents>[0]["parent"]; data: Promise<Awaited<ReturnType<typeof loadReading>> | null> }) {
  const d = await data;
  return d ? <ReadingParents people={people} parent={parent} data={Promise.resolve(d)} /> : null;
}

async function PrizesSlot({ people, data }: { people: Parameters<typeof PrizesCard>[0]["people"]; data: Promise<Awaited<ReturnType<typeof loadPrizesCard>> | null> }) {
  const d = await data;
  return d ? <PrizesCard people={people} data={Promise.resolve(d)} /> : null;
}
