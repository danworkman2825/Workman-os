import Link from "next/link";
import { goalReached, savePointsGoal, saveSplit, takeOut, toggleFeature } from "@/app/core-actions";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Card, InkCard, VoltBar } from "@/components/ui";
import type { LedgerLine } from "@/lib/family";
import { EXTRA_INFO, EXTRAS, type Features } from "@/lib/features";
import { MOOD_SCORE, moodTrend, type MoodPoint } from "@/lib/mvscl";
import { dollars, JAR_LABEL, JARS, type Goal, type Mood, type Money, type Person, type PersonDay, type Split } from "@/lib/types";
import { PaycheckCard } from "@/app/me/[slug]/paycheck-card";
import { groupLines, lineLabel } from "@/lib/money";

const field = "rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold min-w-0";
const volt = "rounded-btn bg-volt px-4 py-2.5 text-sm font-black uppercase italic text-onvolt";

/** Each kid's own page, one tap away, with where they are today. */
export function KidsRow({ days, goals, points }: { days: PersonDay[]; goals: Goal[]; points: Map<string, number> }) {
  const kids = days.filter((d) => d.person.role !== "parent" && d.total > 0);
  return (
    <section aria-label="Kids' pages" className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
      {kids.map(({ person, done, total }) => {
        const goal = goals.find((g) => g.personId === person.id && g.targetPoints);
        const pts = goal ? points.get(goal.id) ?? 0 : 0;
        return (
          <Link key={person.id} href={`/me/${person.slug}`} className="flex items-center gap-3 rounded-card border border-line bg-card p-3">
            <Avatar initials={person.initials} size={36} done={done === total} />
            <span className="min-w-0">
              <span className="block text-[15px] font-extrabold">{person.displayName}</span>
              <span className="block truncate text-xs font-semibold text-muted">
                {done === total ? "All done" : `${total - done} left`}
                {goal ? ` · ${Math.min(pts, goal.targetPoints!)}/${goal.targetPoints} pts` : ""}
              </span>
            </span>
          </Link>
        );
      })}
    </section>
  );
}

/** One goal per kid: X points earns a reward. 1 point per job checked off. */
export function GoalsCard({ kids, goals, points }: { kids: Person[]; goals: Goal[]; points: Map<string, number> }) {
  const reached = kids
    .map((k) => ({ k, g: goals.find((g) => g.personId === k.id && g.targetPoints) }))
    .filter(({ g }) => g && (points.get(g.id) ?? 0) >= g.targetPoints!);
  return (
    <Card className="p-4">
      <div id="goals" className="flex items-baseline justify-between">
        <p className="eyebrow">Goals</p>
        <span className="text-xs font-bold text-muted">1 point per job done</span>
      </div>
      {reached.map(({ k, g }) => (
        <div key={k.id} className="mt-2 flex items-center gap-3 rounded-card border border-ink p-3">
          <Avatar initials={k.initials} size={36} done />
          <p className="min-w-0 flex-1 text-sm font-extrabold">
            {k.displayName} hit the goal<span className="block font-semibold text-muted">{g!.reward ?? g!.title}</span>
          </p>
          <form action={goalReached.bind(null, g!.id)}>
            <SubmitButton pending="…" className={volt}>Reward given</SubmitButton>
          </form>
        </div>
      ))}
      <ul className="mt-1">
        {kids.map((k) => {
          const g = goals.find((x) => x.personId === k.id && x.targetPoints);
          const pts = g ? points.get(g.id) ?? 0 : 0;
          return (
            <li key={k.id} className="border-t border-line py-2.5 first:border-0">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate"><b>{k.displayName}</b> · {g ? g.reward ?? g.title : <span className="text-muted">No goal yet</span>}</span>
                {g && <span className="flex-none font-bold">{Math.min(pts, g.targetPoints!)} of {g.targetPoints}</span>}
              </div>
              {g && <div className="mt-1.5"><VoltBar pct={(pts / g.targetPoints!) * 100} dark={false} /></div>}
            </li>
          );
        })}
      </ul>
      <form action={savePointsGoal} className="mt-3 grid grid-cols-[1fr_90px] gap-2 border-t border-line pt-3 md:grid-cols-[140px_90px_1fr_auto]">
        <select name="personId" className={field} aria-label="Who">
          {kids.map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
        </select>
        <input name="points" required inputMode="numeric" placeholder="Points" defaultValue={50} aria-label="Points needed" className={field} />
        <input name="reward" required maxLength={80} placeholder="Reward, like pick Friday's dinner and movie" aria-label="Reward" className={`${field} col-span-2 md:col-span-1`} />
        <SubmitButton pending="Saving" className={`${volt} col-span-2 md:col-span-1`}>Set goal</SubmitButton>
      </form>
      <p className="mt-2 text-xs text-muted">Setting a new goal replaces the old one and starts the count from today. About 50 points is a week of jobs.</p>
    </Card>
  );
}

/** Three jars per kid, after 10% tithing. Parents take money out for real costs so kids see what things cost. */
export function MoneyCard({ kids, balances, splits, lines }: { kids: Person[]; balances: Map<string, Money>; splits: Map<string, Split>; lines: LedgerLine[] }) {
  const name = (id: string) => kids.find((k) => k.id === id)?.displayName ?? "";
  const teens = kids.filter((k) => k.role === "teen");
  return (
    <Card className="p-4">
      <div id="money" className="flex items-baseline justify-between">
        <p className="eyebrow">Money jars</p>
        <span className="text-xs font-bold text-muted">10% tithing first</span>
      </div>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_repeat(3,minmax(0,76px))] gap-x-3 gap-y-2 text-sm">
        <span />
        {JARS.map((b) => <span key={b} className="text-right text-[11px] font-bold uppercase text-muted">{JAR_LABEL[b]}</span>)}
        {kids.map((k) => {
          const m = balances.get(k.id) ?? { tithing: 0, fun: 0, save: 0, stuff: 0 };
          return [
            <span key={k.id} className="font-bold">{k.displayName}</span>,
            ...JARS.map((b) => <span key={k.id + b} className="text-right font-semibold">{dollars(m[b])}</span>),
          ];
        })}
      </div>

      <form action={takeOut} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 md:grid-cols-[120px_120px_90px_1fr_auto]">
        <select name="personId" className={field} aria-label="Whose jar">
          {kids.map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
        </select>
        <select name="bucket" defaultValue="stuff" className={field} aria-label="Which jar">
          {JARS.map((b) => <option key={b} value={b}>{JAR_LABEL[b]}</option>)}
        </select>
        <input name="amount" required inputMode="decimal" placeholder="$" aria-label="Amount" className={field} />
        <input name="note" required maxLength={60} placeholder="What for, like soccer fee" aria-label="What for" className={field} />
        <SubmitButton pending="…" className="col-span-2 rounded-btn border border-ink px-4 py-2.5 text-sm font-black uppercase italic md:col-span-1">Take out</SubmitButton>
      </form>
      <p className="mt-2 text-xs text-muted">Paid for something with their money? Take it out here so they see what it cost. Send real money through Apple Cash as usual.</p>

      {lines.length > 0 && (
        <details className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-xs font-bold uppercase text-muted">Recent money</summary>
          <ul className="mt-1">
            {groupLines(lines).slice(0, 10).map((l, i) => (
              <li key={i} className="flex justify-between gap-3 border-t border-line py-1.5 text-[13px] first:border-0">
                <span className="min-w-0 truncate"><b>{name(l.personId)}</b> · {l.note}</span>
                <span className="flex-none font-bold">{lineLabel(l)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="mt-3 border-t border-line pt-3">
        <summary className="cursor-pointer text-xs font-bold uppercase text-muted">How each dollar splits</summary>
        <ul className="mt-2 flex flex-col gap-2">
          {kids.map((k) => {
            const s = splits.get(k.id)!;
            return (
              <li key={k.id}>
                <form action={saveSplit} className="grid grid-cols-[minmax(0,1fr)_repeat(5,52px)_auto] items-center gap-1.5 text-xs">
                  <input type="hidden" name="personId" value={k.id} />
                  <span className="truncate text-sm font-bold">{k.displayName}</span>
                  {(["tithing", "fun", "save", "stuff", "match"] as const).map((key) => (
                    <label key={key} className="flex flex-col text-[10px] font-bold uppercase text-muted">
                      {key === "match" ? "Match" : key === "stuff" ? "Stuff" : JAR_LABEL[key]}
                      <input name={key} inputMode="numeric" defaultValue={s[key]} className="mt-0.5 w-full rounded-[6px] border border-line bg-canvas px-1.5 py-1.5 text-sm font-semibold text-ink" />
                    </label>
                  ))}
                  <SubmitButton pending="…" className="self-end rounded-[6px] border border-line px-2 py-1.5 font-bold uppercase">Save</SubmitButton>
                </form>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-muted">Percent of each dollar. The first four add up to 100. Match is what you add on top of what goes into My Stuff.</p>
      </details>

      {teens.map((t) => (
        <div key={t.id} className="mt-3">
          <PaycheckCard personId={t.id} name={t.displayName} self={false} />
        </div>
      ))}
    </Card>
  );
}

const MOOD_WORD: Record<Mood, string> = { rough: "Rough", meh: "Meh", okay: "Okay", good: "Good", great: "Great" };

function MoodBars({ days }: { days: (Mood | null)[] }) {
  return (
    <div className="flex h-8 items-end gap-[3px]" role="img" aria-label={`Mood, last 7 days: ${days.map((d) => (d ? MOOD_WORD[d] : "no tap")).join(", ")}`}>
      {days.map((d, i) => (
        <i key={i} className={`w-[6px] rounded-[2px] ${d ? (MOOD_SCORE[d] <= 2 ? "bg-muted" : "bg-ink") : "bg-ring"}`} style={{ height: d ? `${MOOD_SCORE[d] * 20}%` : "12%" }} />
      ))}
    </div>
  );
}

/** Wellbeing: everyone's daily check-in, last 7 days, with a nudge when someone's been low two weeks running. */
export function WellbeingCard({ kids, moods }: { kids: Person[]; moods: MoodPoint[] }) {
  const rows = kids.map((k) => ({ k, t: moodTrend(moods, k.id) }));
  const low = rows.filter((r) => r.t.dip);
  return (
    <Card className="p-4">
      <div id="wellbeing" className="flex items-baseline justify-between">
        <p className="eyebrow">Wellbeing</p>
        <span className="text-xs font-bold text-muted">Daily check-in, last 7 days</span>
      </div>
      {low.map(({ k }) => (
        <InkCard key={k.id} className="mt-2 p-3 text-sm font-bold">
          {k.displayName} has been lower than usual for two weeks. Some one-on-one time could help.
        </InkCard>
      ))}
      <ul className="mt-1 grid grid-cols-2 gap-x-4 md:grid-cols-3">
        {rows.map(({ k, t }) => (
          <li key={k.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5">
            <span className="text-sm font-bold">{k.displayName}</span>
            <MoodBars days={t.last7} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Everything outside the core, switched off for now. Turn one on when the basics are sticking. */
export function FeaturesCard({ on }: { on: Features }) {
  return (
    <Card className="p-4">
      <p className="eyebrow">More features</p>
      <p className="mt-1 text-xs text-muted">Off for now so the app stays simple. Nothing is deleted. Turn one on when the basics are sticking.</p>
      <ul className="mt-1">
        {EXTRAS.map((key) => (
          <li key={key} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold">{EXTRA_INFO[key].label}</span>
              <span className="block text-xs text-muted">{EXTRA_INFO[key].note}</span>
            </span>
            <form action={toggleFeature.bind(null, key, !on[key])}>
              <SubmitButton
                pending="…"
                className={`min-w-[64px] rounded-full px-3 py-1.5 text-xs font-black uppercase ${on[key] ? "bg-volt text-onvolt" : "border border-line text-muted"}`}
              >
                {on[key] ? "On" : "Off"}
              </SubmitButton>
            </form>
          </li>
        ))}
      </ul>
    </Card>
  );
}
