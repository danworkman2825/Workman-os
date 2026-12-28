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
  const familyGoal = goals.find((g) => g.personId === null);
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
        <p className="mt-1 text-xs text-muted">Extra work beyond daily jobs. Pays real money. Add points too if you want it to count toward their goal.</p>
        <ul className="mt-1">
          {active.map((g) => (
            <li key={g.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
              <span className="w-14 font-extrabold">{g.payCents ? dollars(g.payCents) : `${gigPts.get(g.id) ?? 0} pts`}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{g.title}</p>
                <p className="text-xs text-muted">
                  {g.status === "claimed" ? `${name(g.claimedBy)} is on it` : g.forPerson ? `For ${name(g.forPerson)}` : "Open to anyone"}
                  {g.goalId && familyGoal?.id === g.goalId ? ` · pays into ${familyGoal.title}` : ""}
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
          {familyGoal && (
            <label className="col-span-2 flex items-center gap-2 text-sm font-semibold md:col-span-4">
              <input type="checkbox" name="goalId" value={familyGoal.id} className="h-4 w-4" /> Pays into {familyGoal.title} instead
            </label>
          )}
          <button className={`${volt} col-span-2`}>Add gig</button>
        </form>
      </Card>

      {on.reading && <ReadingParentsSlot people={people} parent={parent} data={readingP} />}
      {on.prizes && <PrizesSlot people={people} data={prizesP} />}

      {/* Family goal */}
      <Card className="p-4">
        <p className="eyebrow">Family goal</p>
        {familyGoal && familyGoal.targetCents ? (
          <div className="mt-2">
            <div className="flex items-baseline justify-between">
              <p className="display text-[24px]">{familyGoal.title}</p>
              <p className="font-extrabold">{dollars(familyGoal.savedCents)} <span className="text-muted">of {dollars(familyGoal.targetCents)}</span></p>
            </div>
            <div className="mt-2"><VoltBar pct={(familyGoal.savedCents / familyGoal.targetCents) * 100} dark={false} /></div>
            <form action={addToGoal} className="mt-3 flex gap-2">
              <input type="hidden" name="id" value={familyGoal.id} />
              <input name="amount" inputMode="decimal" placeholder="$ add" className={`${field} w-28`} />
              <button className="rounded-btn border border-line px-4 text-sm font-bold ">Add money</button>
            </form>
          </div>
        ) : null}
        <form action={saveGoal} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
          {familyGoal && <input type="hidden" name="id" value={familyGoal.id} />}
          <input name="title" required defaultValue={familyGoal?.title} placeholder="Goal, like Spring break" className={`${field} col-span-2`} />
          <input name="detail" defaultValue={familyGoal?.detail ?? ""} placeholder="One line about it" className={`${field} col-span-2`} />
          <input name="target" inputMode="decimal" defaultValue={familyGoal?.targetCents ? familyGoal.targetCents / 100 : ""} placeholder="$ target" className={field} />
          <input type="hidden" name="pillar" value="legacy" />
          <button className={volt}>{familyGoal ? "Save" : "Set goal"}</button>
        </form>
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
