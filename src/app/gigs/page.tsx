import Link from "next/link";
import { Avatar, Card, InkCard, VoltBar } from "@/components/ui";
import { family } from "@/lib/family";
import { features } from "@/lib/features";
import { familyGoalProgress, num } from "@/lib/goals";
import { prizes } from "@/lib/prizes";
import { store } from "@/lib/store";
import { dollars } from "@/lib/types";

// Kitchen view of every gig. Kids claim from their own screen.
export default async function Gigs() {
  const [people, gigs, goals, on, pts, goalPts] = await Promise.all([store.people(), family.gigs(), family.goals(), features(), prizes.gigPoints(), family.goalPoints()]);
  const name = (id: string | null) => people.find((p) => p.id === id);
  const familyGoal = familyGoalProgress(goals, goalPts);
  const open = gigs.filter((g) => g.status === "open");
  const taken = gigs.filter((g) => g.status !== "open");
  return (
    <main className="mx-auto flex min-h-dvh max-w-[900px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href="/" className="eyebrow">← Board</Link>
      <div className="flex items-end justify-between gap-3">
        <h1 className="display text-[44px]">Gigs</h1>
        {on.prizes && <Link href="/prizes" className="mb-1 rounded-btn border border-ink px-3.5 py-2 text-[13px] font-extrabold ">Prize store →</Link>}
      </div>
      <p className="-mt-2 text-sm font-semibold text-muted">Gigs are extra work for money or points, on top of your daily jobs. Finish your jobs, then tap your card on the board to claim one.</p>

      {familyGoal ? (
        <InkCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">Family goal · {familyGoal.title}</p>
          <p className="display mt-1 text-[32px]">{num(familyGoal.points)} <span className="text-[18px] text-[#c5d3ce]">of {num(familyGoal.target)} points</span></p>
          <div className="mt-3"><VoltBar pct={familyGoal.pct} /></div>
          <p className="mt-3 text-[14px] text-[#c5d3ce]">{familyGoal.full ? "All filled up. You earned it!" : `${num(familyGoal.left)} to go. Every job anyone checks off adds that job's points.`}</p>
        </InkCard>
      ) : null}

      <div className="grid gap-2.5 md:grid-cols-2">
        {open.map((g) => (
          <Card key={g.id} className="flex items-center gap-4 p-4">
            <span className="display w-20 flex-none text-[30px]">{g.payCents ? dollars(g.payCents) : `${pts.get(g.id) ?? 0} pts`}</span>
            <div className="min-w-0">
              <p className="font-extrabold">{g.title}</p>
              <p className="text-xs text-muted">
                {g.forPerson ? `${name(g.forPerson)?.displayName} only` : "Anyone"}
                {g.payCents && pts.get(g.id) ? ` · +${pts.get(g.id)} pts` : ""}
                {g.dueLabel ? ` · ${g.dueLabel}` : ""}
              </p>
            </div>
          </Card>
        ))}
        {open.length === 0 && <p className="text-sm text-muted">No open gigs right now.</p>}
      </div>

      <Link href="/gigs/ideas" className="grid min-h-[52px] place-items-center rounded-btn border border-ring bg-card text-[16px] font-bold">Gig ideas</Link>

      {taken.length > 0 && (
        <Card className="p-4">
          <p className="eyebrow mb-1">In progress</p>
          <ul>
            {taken.map((g) => {
              const who = name(g.claimedBy);
              return (
                <li key={g.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
                  {who && <Avatar initials={who.initials} size={28} done={g.status === "done"} />}
                  <span className="flex-1 text-sm font-bold">{g.title}</span>
                  <span className="text-xs font-bold text-muted">{g.status === "done" ? "Waiting for payday" : "On it"}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </main>
  );
}
