import Link from "next/link";
import { trailProgress, type ReadingLog, type Trail } from "@/lib/reading";
import type { Person } from "@/lib/types";

/** Route shape as fractions of the map; checkpoints spread along it by minutes. */
const ROUTE = [[0.05, 0.86], [0.18, 0.72], [0.3, 0.78], [0.42, 0.58], [0.54, 0.62], [0.63, 0.44], [0.73, 0.4], [0.82, 0.24], [0.92, 0.13]];

function along(frac: number, w: number, h: number) {
  const pts = ROUTE.map(([x, y]) => [x * w, y * h]);
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  let d = Math.max(0, Math.min(1, frac)) * total;
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i]) {
      const t = lens[i] ? d / lens[i] : 0;
      return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, seg: i };
    }
    d -= lens[i];
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: last[1], seg: lens.length - 1 };
}

/** Topo-line map with the family marker on the route. */
export function TrailMap({ trail, minutes, w = 360, h = 210, labels = false }: { trail: Trail; minutes: number; w?: number; h?: number; labels?: boolean }) {
  const pts = ROUTE.map(([x, y]) => [x * w, y * h]);
  const frac = minutes / trail.targetMinutes;
  const me = along(frac, w, h);
  const donePath = [...pts.slice(0, me.seg + 1), [me.x, me.y]];
  const peak = pts[pts.length - 1];
  const big = w > 600;
  const cps = trail.checkpoints.map((c) => ({ ...c, p: along(c.at / trail.targetMinutes, w, h), hit: minutes >= c.at }));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block h-auto w-full" role="img" aria-label={`${trail.title}: ${minutes} of ${trail.targetMinutes} minutes`}>
      {Array.from({ length: 10 }, (_, i) => (
        <ellipse key={`a${i}`} cx={peak[0]} cy={peak[1]} rx={30 + i * (big ? 80 : 36)} ry={20 + i * (big ? 52 : 24)} fill="none" stroke="#2C2D31" strokeWidth="1" />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <ellipse key={`b${i}`} cx={w * 0.28} cy={h * 0.92} rx={30 + i * (big ? 60 : 28)} ry={18 + i * (big ? 36 : 16)} fill="none" stroke="#2C2D31" strokeWidth="1" />
      ))}
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#5E6066" strokeWidth="3" strokeDasharray="6 6" />
      <polyline points={donePath.map((p) => p.join(",")).join(" ")} fill="none" stroke="#D4FF3A" strokeWidth={big ? 6 : 4} strokeLinejoin="round" />
      {cps.map((c, i) => {
        const s = big ? 18 : 13;
        const left = c.p.x > w * 0.6;
        return (
          <g key={i}>
            <rect x={c.p.x - s / 2} y={c.p.y - s / 2} width={s} height={s} rx="3" fill={c.hit ? "#D4FF3A" : "#0A0A0A"} stroke="#D4FF3A" strokeWidth="2" />
            {labels && (
              <text x={left ? c.p.x - 14 : c.p.x + 14} y={c.p.y - 14} textAnchor={left ? "end" : "start"} fontWeight="900" fontStyle="italic" fontSize={big ? 15 : 10} fill={c.hit ? "#D4FF3A" : "#A9ABB1"}>
                {c.reward.toUpperCase()}
              </text>
            )}
          </g>
        );
      })}
      <circle cx={me.x} cy={me.y} r={big ? 18 : 11} fill="#0A0A0A" stroke="#D4FF3A" strokeWidth="4" />
      <circle cx={me.x} cy={me.y} r={big ? 7 : 4} fill="#D4FF3A" />
    </svg>
  );
}

const GRAYS = ["#D4FF3A", "#FAFAFA", "#A9ABB1", "#5E6066", "#3A3B40", "#2A2A2A"];

/** The family trail: minutes read at home move everyone toward the reward. */
export function TrailCard({ trail, logs, people, compact = false }: { trail: Trail; logs: ReadingLog[]; people: Person[]; compact?: boolean }) {
  const pr = trailProgress(trail, logs);
  const carriers = [...pr.byPerson.entries()].sort((a, b) => b[1] - a[1]);
  const who = (id: string) => people.find((p) => p.id === id);
  const sorted = [...trail.checkpoints].sort((a, b) => a.at - b.at);

  if (compact)
    return (
      <Link href="/read" className="block overflow-hidden rounded-card bg-[#0A0A0A] text-white">
        <TrailMap trail={trail} minutes={pr.minutes} h={150} />
        <div className="px-4 pb-4 pt-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A9ABB1]">Family trail · {trail.title}</p>
          <p className="display mt-1 text-[22px]">{pr.minutes.toLocaleString("en-US")} of {trail.targetMinutes.toLocaleString("en-US")} min</p>
          <p className="mt-1 text-[12px] font-semibold text-[#A9ABB1]">
            {pr.done ? "You made it. Every minute counted." : pr.next ? `${(pr.next.at - pr.minutes).toLocaleString("en-US")} min to ${pr.next.reward}` : "Every minute you read at home moves the family."}
          </p>
        </div>
      </Link>
    );

  return (
    <section className="overflow-hidden rounded-card bg-[#0A0A0A] text-white">
      <div className="px-5 pt-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A9ABB1]">Family trail</p>
        <h2 className="display mt-1 text-[34px]">{trail.title}</h2>
      </div>
      <TrailMap trail={trail} minutes={pr.minutes} w={560} h={300} labels />
      <div className="px-5 pb-5">
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-extrabold">{pr.minutes.toLocaleString("en-US")} of {trail.targetMinutes.toLocaleString("en-US")} minutes</span>
          <span className="text-[13px] font-extrabold text-volt">{Math.round(pr.pct)}%</span>
        </div>
        <div className="mt-2 h-[8px] overflow-hidden rounded bg-[#2A2A2A]"><div className="h-full rounded bg-volt" style={{ width: `${pr.pct}%` }} /></div>
        <ul className="mt-3">
          {sorted.map((c, i) => {
            const hit = pr.minutes >= c.at;
            return (
              <li key={i} className="flex items-center gap-3 border-t border-[#2A2A2A] py-2.5 first:border-0">
                <span className={`grid h-7 w-7 flex-none place-items-center rounded-[7px] border-[1.5px] text-[12px] font-black italic ${hit ? "border-volt bg-volt text-onvolt" : "border-[#5E6066]"}`}>
                  {hit ? "✓" : i === sorted.length - 1 ? "▲" : i + 1}
                </span>
                <span className="flex-1 text-[14px] font-bold">{c.reward}</span>
                <span className="text-[12px] font-semibold text-[#A9ABB1]">{hit ? "Reached" : `${(c.at - pr.minutes).toLocaleString("en-US")} min away`}</span>
              </li>
            );
          })}
        </ul>
        {carriers.length > 0 && (
          <>
            <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#A9ABB1]">Who&apos;s carrying us</p>
            <div className="mt-2 flex h-[10px] overflow-hidden rounded-[5px]">
              {carriers.map(([id, m], i) => <i key={id} style={{ flex: m, background: GRAYS[Math.min(i, GRAYS.length - 1)] }} />)}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-extrabold">
              {carriers.map(([id, m], i) => (
                <span key={id} className="flex items-center gap-1">
                  <i className="inline-block h-2 w-2 rounded-full" style={{ background: GRAYS[Math.min(i, GRAYS.length - 1)] }} />
                  {who(id)?.displayName ?? "?"} {m} min
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
