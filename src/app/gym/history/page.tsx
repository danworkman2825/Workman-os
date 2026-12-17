import Link from "next/link";
import { Avatar, Card, InkCard } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { gym } from "@/lib/gym/data";
import { exercise, RACE } from "@/lib/gym/library";
import { addDays, MAIN_LIFT_KEY, MAIN_LIFT_LABEL, mondayOf, type MainLift } from "@/lib/gym/program";
import { e1rm, fmtTime, isForTime, paceOf, type SetRow } from "@/lib/gym/progress";
import { gymPeople } from "@/lib/gym/who";
import { isDemo } from "@/lib/store";
import { GymHeader } from "../gym-ui";

export default async function GymLog() {
  const { me, partner } = await gymPeople();
  if (!me) return null;
  const ids = [me.id, ...(partner ? [partner.id] : [])];
  const from = addDays(mondayOf(todayISO()), -7 * 11);
  const [sessions, history] = await Promise.all([gym.sessions(ids, from), gym.history(me.id)]);
  const done = sessions.filter((s) => s.status === "done");

  // Best estimated max and heaviest set for the four main lifts.
  const lifts = (Object.keys(MAIN_LIFT_KEY) as MainLift[]).map((l) => {
    const rows = history.filter((r) => r.exerciseKey === MAIN_LIFT_KEY[l]);
    const best = rows.reduce<SetRow | null>((b, r) => (e1rm(r.weight, r.reps) > e1rm(b?.weight ?? 0, b?.reps ?? 0) ? r : b), null);
    return { l, key: MAIN_LIFT_KEY[l], best, est: best ? Math.round(e1rm(best.weight, best.reps)) : 0 };
  });
  const bestTime = (key: string, meters: number) => {
    const rows = history.filter((r) => r.exerciseKey === key && r.meters === meters && r.seconds);
    return rows.length ? Math.min(...rows.map((r) => r.seconds!)) : null;
  };
  const heaviest = (key: string) => {
    const rows = history.filter((r) => r.exerciseKey === key && r.weight);
    return rows.length ? Math.max(...rows.map((r) => r.weight!)) : null;
  };
  const stationBests = [
    { key: "run", label: "1 km run", v: bestTime("run", 1000), kind: "time" as const },
    ...RACE.map((s) =>
      s.meters && (s.key === "ski_erg" || s.key === "row_erg")
        ? { key: s.key, label: `${s.label} 1000 m`, v: bestTime(s.key, 1000), kind: "time" as const }
        : { key: s.key, label: s.label, v: s.key === "burpee_broad_jump" ? bestTime(s.key, 80) : heaviest(s.key), kind: s.key === "burpee_broad_jump" ? ("time" as const) : ("lb" as const) },
    ),
  ];
  const sims = done.filter((s) => s.personId === me.id && isForTime(s));
  const simTotals = await Promise.all(sims.slice(0, 6).map(async (s) => ({ s, t: ((await gym.session(s.id))?.sets ?? []).reduce((n, r) => n + (r.seconds ?? 0), 0) })));

  // Group sessions into weeks.
  const weeks = new Map<string, typeof done>();
  for (const s of done) {
    const w = mondayOf(s.onDate);
    weeks.set(w, [...(weeks.get(w) ?? []), s]);
  }
  const who = (pid: string) => (pid === me.id ? me : partner)!;
  const mins = (s: (typeof done)[number]) => Math.round((new Date(s.finishedAt!).getTime() - new Date(s.startedAt).getTime()) / 60000);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-14 pt-[max(22px,env(safe-area-inset-top))]">
      <GymHeader active="history" initials={me.initials} name={me.displayName} demo={isDemo} partnerSlug={partner?.slug} />

      <InkCard className="p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">Strength · best estimated max</p>
        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
          {lifts.map(({ l, key, best, est }) => (
            <li key={l}>
              <Link href={`/gym/lift/${key}`} className="block">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#9a9ca1]">{MAIN_LIFT_LABEL[l]}</p>
                <p className="display text-[30px]">{est || "–"}<span className="ml-1 text-sm not-italic text-[#9a9ca1]">{est ? "lb" : ""}</span></p>
                {best && <p className="text-[11px] font-semibold text-[#c5d3ce]">{best.weight} x {best.reps}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </InkCard>

      <Card className="p-4">
        <p className="eyebrow">Hyrox bests</p>
        <ul className="mt-1">
          {stationBests.map((b) => (
            <li key={b.label} className="flex items-center justify-between border-t border-line py-2 text-sm first:border-0">
              <Link href={`/gym/lift/${b.key}`} className="font-bold">{b.label}</Link>
              <span className="font-extrabold">{b.v == null ? <span className="text-muted">–</span> : b.kind === "time" ? `${fmtTime(b.v)}${b.key === "run" ? ` · ${paceOf(1000, b.v)}` : ""}` : b.key === "wall_balls" ? `${Math.round(b.v / 2.20462)} kg ball` : `${b.v} lb`}</span>
            </li>
          ))}
        </ul>
        {simTotals.length > 0 && (
          <div className="mt-3 border-t border-line pt-3">
            <p className="eyebrow">Simulations</p>
            <ul className="mt-1">
              {simTotals.map(({ s, t }) => (
                <li key={s.id} className="flex justify-between py-1.5 text-sm">
                  <Link href={`/gym/s/${s.id}`} className="font-bold">{s.title} <span className="font-medium text-muted">· {s.onDate.slice(5)}</span></Link>
                  <span className="font-extrabold tabular-nums">{fmtTime(t)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {[...weeks.entries()].map(([w, list]) => (
        <Card key={w} className="p-4">
          <div className="flex items-baseline justify-between">
            <p className="eyebrow">Week of {new Date(`${w}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</p>
            <p className="text-xs font-bold text-muted">
              {ids.map((pid) => `${who(pid).initials} ${list.filter((s) => s.personId === pid).length}`).join(" · ")}
            </p>
          </div>
          <ul className="mt-1">
            {list.map((s) => (
              <li key={s.id} className="border-t border-line first:border-0">
                <Link href={`/gym/s/${s.id}`} className="flex items-center gap-3 py-2.5">
                  <Avatar initials={who(s.personId).initials} size={28} done={s.personId === me.id} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-extrabold">{s.title}</span>
                    <span className="block text-xs font-semibold text-muted">
                      {new Date(`${s.onDate}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })} · {mins(s)} min
                      {s.items.length ? ` · ${[...new Set(s.items.filter((i) => !i.hidden).map((i) => exercise(i.key).name))].slice(0, 3).join(", ")}` : ""}
                    </span>
                  </span>
                  <span className="text-xs font-black text-muted">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
      {done.length === 0 && <p className="text-sm font-semibold text-muted">Nothing logged yet. Your first session shows up here.</p>}
    </main>
  );
}
