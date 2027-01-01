import Link from "next/link";
import { goalReached, savePointsGoal, toggleFeature } from "@/app/core-actions";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Card, VoltBar } from "@/components/ui";
import { EXTRA_INFO, EXTRAS, type Features } from "@/lib/features";
import { MOOD_SCORE, moodTrend, type MoodPoint } from "@/lib/mvscl";
import { dollars, type Earned, type Goal, type Mood, type Person, type PersonDay } from "@/lib/types";
import { earnedTotals } from "@/lib/money";

const field = "rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold min-w-0";
const volt = "rounded-btn bg-volt px-4 py-2.5 text-sm font-black text-onvolt";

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

/** One goal per kid: X points earns a reward. Each job adds its own points. */
export function GoalsCard({ kids, goals, points }: { kids: Person[]; goals: Goal[]; points: Map<string, number> }) {
  const reached = kids
    .map((k) => ({ k, g: goals.find((g) => g.personId === k.id && g.targetPoints) }))
    .filter(({ g }) => g && (points.get(g.id) ?? 0) >= g.targetPoints!);
  return (
    <Card className="p-4">
      <div id="goals" className="flex items-baseline justify-between">
        <p className="eyebrow">Goals</p>
        <span className="text-xs font-bold text-muted">Each job adds its points</span>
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

/** What each kid has earned from gigs with a $ on them. Fills in by itself when a parent taps Paid. */
export function MoneyCard({ kids, earned }: { kids: Person[]; earned: Earned[] }) {
  const totals = earnedTotals(earned);
  const name = (id: string) => kids.find((k) => k.id === id)?.displayName ?? "";
  const recent = earned.filter((e) => kids.some((k) => k.id === e.personId)).slice(0, 10);
  return (
    <Card className="p-4">
      <div id="money" className="flex items-baseline justify-between">
        <p className="eyebrow">Gig money</p>
        <span className="text-xs font-bold text-muted">Earned so far</span>
      </div>
      <ul className="mt-1">
        {kids.map((k) => (
          <li key={k.id} className="flex items-baseline justify-between gap-3 border-t border-line py-2.5 text-sm first:border-0">
            <span className="font-bold">{k.displayName}</span>
            <span className="text-[16px] font-extrabold">{dollars(totals.get(k.id) ?? 0)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted">Adds up when you tap Paid on a gig with a $ on it. Send the real money through Apple Cash.</p>
      {recent.length > 0 && (
        <details className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-xs font-bold text-muted">Recent gigs paid</summary>
          <ul className="mt-1">
            {recent.map((e) => (
              <li key={`${e.personId}-${e.at}-${e.title}`} className="flex justify-between gap-3 border-t border-line py-1.5 text-[13px] first:border-0">
                <span className="min-w-0 truncate"><b>{name(e.personId)}</b> · {e.title}</span>
                <span className="flex-none font-bold">+{dollars(e.cents)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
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
  return (
    <Card className="p-4">
      <div id="wellbeing" className="flex items-baseline justify-between">
        <p className="eyebrow">Wellbeing</p>
        <span className="text-xs font-bold text-muted">Daily check-in, last 7 days</span>
      </div>
      <ul className="mt-1 grid grid-cols-2 gap-x-6">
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
                className={`min-w-[64px] rounded-full px-3 py-1.5 text-xs font-black ${on[key] ? "bg-volt text-onvolt" : "border border-line text-muted"}`}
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
