import type { Kind } from "@/lib/training/types";

export const KIND_LABEL: Record<Kind, string> = {
  warmup: "Warm-up",
  sprint: "Sprint",
  jump: "Jump",
  plyo: "Plyo",
  lift: "Lift",
  skill: "Skill",
  core: "Core",
  mobility: "Mobility",
  game: "Game",
  conditioning: "Engine",
};

/** Tiny trend line for a metric. Volt dot on the best mark, or on the newest one with `dot="latest"`. */
export function Spark({ values, lowerIsBetter, dot = "best", width = 96, height = 28 }: { values: number[]; lowerIsBetter?: boolean; dot?: "best" | "latest"; width?: number; height?: number }) {
  if (values.length < 2) return <div style={{ width, height }} aria-hidden />;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => 3 + (i / (values.length - 1)) * (width - 6);
  // Up always means better, so sprint times are flipped.
  const y = (v: number) => {
    const t = (v - min) / span;
    return 3 + (lowerIsBetter ? t : 1 - t) * (height - 6);
  };
  const bi = dot === "latest" ? values.length - 1 : values.lastIndexOf(lowerIsBetter ? min : max);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible" aria-hidden>
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="var(--wos-ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(bi)} cy={y(values[bi])} r={4} fill="#D4FF3A" stroke="var(--wos-ink)" strokeWidth={1.5} />
    </svg>
  );
}

/** One square per week. Ink = every session done, half = some, outline = none, volt ring = this week. */
export function WeekStrip({ weeks, current }: { weeks: { n: number; done: number; total: number }[]; current: number }) {
  return (
    <div className="flex gap-1" aria-label="Weeks">
      {weeks.map((w) => {
        const full = w.total > 0 && w.done >= w.total;
        const some = w.done > 0 && !full;
        return (
          <div
            key={w.n}
            title={`Week ${w.n}: ${w.done} of ${w.total}`}
            className={`relative h-6 flex-1 overflow-hidden rounded-[4px] border ${w.n === current ? "border-ink border-2" : "border-line"} ${full ? "bg-ink" : "bg-card"}`}
          >
            {some && <i className="absolute inset-x-0 bottom-0 bg-ink/40" style={{ height: `${(w.done / w.total) * 100}%` }} />}
          </div>
        );
      })}
    </div>
  );
}
