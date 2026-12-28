import Link from "next/link";
import { Card, InkCard } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { gym } from "@/lib/gym/data";
import { exercise } from "@/lib/gym/library";
import { bySession, e1rm, fmtTime, paceOf } from "@/lib/gym/progress";
import { gymPeople } from "@/lib/gym/who";

/** One exercise over time: best estimated max (lifts) or best time (runs, ergs). */
export default async function LiftHistory({ params, searchParams }: PageProps<"/gym/lift/[key]">) {
  const { key } = await params;
  const ex = exercise(decodeURIComponent(key));
  const [{ me: self, people }, { p }] = await Promise.all([gymPeople(), searchParams]);
  // Kids' lifts open from their own training page; a parent can look too.
  const kid = typeof p === "string" ? people.find((x) => x.slug === p && x.role !== "parent") : undefined;
  const me = kid && (await canActFor(kid.id)) ? kid : self;
  if (!me) return null;
  const log = me.role === "parent" ? "/gym/history" : `/train/${me.slug}?tab=log`;
  const rows = await gym.history(me.id, ex.key);
  const sessions = bySession(rows); // newest first
  const timed = ex.measure === "distance";
  // Most common distance, so times compare like for like.
  const meters = timed ? mode(rows.map((r) => r.meters).filter((m): m is number => !!m)) : null;
  const points = sessions
    .map((s) => {
      if (timed) {
        const t = s.filter((r) => r.meters === meters && r.seconds).map((r) => r.seconds!);
        return t.length ? { date: s[0].onDate, v: Math.min(...t) } : null;
      }
      const v = ex.measure === "load" ? Math.max(...s.map((r) => e1rm(r.weight, r.reps))) : ex.measure === "carry" ? Math.max(...s.map((r) => r.weight ?? 0)) : Math.max(...s.map((r) => r.reps ?? 0));
      return v ? { date: s[0].onDate, v: Math.round(v) } : null;
    })
    .filter((p): p is { date: string; v: number } => !!p)
    .reverse();
  const best = points.length ? (timed ? Math.min(...points.map((p) => p.v)) : Math.max(...points.map((p) => p.v))) : null;
  const label = timed ? `Best ${meters} m` : ex.measure === "load" ? "Best estimated max" : ex.measure === "carry" ? "Heaviest" : "Most reps";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-14 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href={log} className="eyebrow">← Log</Link>
      <h1 className="display text-[36px]">{ex.name}</h1>
      <InkCard className="p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">{label}</p>
        <p className="display mt-1 text-[44px]">
          {best == null ? "–" : timed ? fmtTime(best) : best}
          {best != null && !timed && <span className="ml-1 text-base not-italic text-[#9a9ca1]">{ex.measure === "body" ? "reps" : "lb"}</span>}
        </p>
        {timed && best && meters && meters >= 200 ? <p className="text-sm font-semibold text-[#c5d3ce]">{paceOf(meters, best)}</p> : null}
        {points.length > 1 && <Trend points={points} lowerIsBetter={timed} />}
      </InkCard>
      <Card className="p-4">
        <p className="eyebrow">Every session</p>
        {sessions.length === 0 && <p className="mt-2 text-sm font-semibold text-muted">Not logged yet.</p>}
        <ul className="mt-1">
          {sessions.slice(0, 40).map((s) => (
            <li key={s[0].sessionId} className="border-t border-line py-2.5 first:border-0">
              <Link href={`/gym/s/${s[0].sessionId}`} className="flex items-baseline justify-between gap-3">
                <span className="w-16 flex-none text-xs font-extrabold text-muted">
                  {new Date(`${s[0].onDate}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                </span>
                <span className="flex-1 text-sm font-bold">
                  {s.map((r) => (r.weight && r.reps ? `${r.weight}x${r.reps}` : r.reps ? `${r.reps}` : r.seconds ? fmtTime(r.seconds) : r.weight ? `${r.weight} lb ${r.meters ?? ""}m` : `${r.meters ?? ""}m`)).join("  ")}
                </span>
                {s.some((r) => r.isPr) && <span className="rounded-full bg-volt px-2 py-0.5 text-[10px] font-black text-onvolt">PR</span>}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}

function mode(xs: number[]) {
  const c = new Map<number, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Minimal trend line on the ink card: white line, volt dot on the latest session. */
function Trend({ points, lowerIsBetter }: { points: { date: string; v: number }[]; lowerIsBetter: boolean }) {
  const W = 560, H = 120, P = 8;
  const vs = points.map((p) => p.v);
  const min = Math.min(...vs), max = Math.max(...vs);
  const span = max - min || 1;
  const x = (i: number) => P + (i / (points.length - 1)) * (W - 2 * P);
  const y = (v: number) => {
    const t = (v - min) / span;
    return P + (lowerIsBetter ? t : 1 - t) * (H - 2 * P);
  };
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-[120px] w-full" role="img" aria-label={`Trend over ${points.length} sessions`}>
      <path d={d} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.v)} r="3" fill="#111214" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5" />)}
      <circle cx={x(points.length - 1)} cy={y(last.v)} r="6" fill="#D4FF3A" />
    </svg>
  );
}
