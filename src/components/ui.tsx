import type { Pillar } from "@/lib/types";
import { PILLAR_LABEL } from "@/lib/types";

export function Avatar({ initials, size = 56, done = false }: { initials: string; size?: number; done?: boolean }) {
  return (
    <div
      className={`grid place-items-center rounded-full font-black italic uppercase ${
        done ? "bg-inv text-oninv" : "bg-soft text-ink"
      }`}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden
    >
      {initials}
    </div>
  );
}

/** Progress ring. Volt only when the ring is closed. */
export function Ring({ done, total, size = 72, stroke = 7 }: { done: number; total: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = total ? done / total : 0;
  const closed = total > 0 && done === total;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${done} of ${total} done`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--wos-ring)" strokeWidth={stroke} />
      {pct > 0 && <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={closed ? "#D4FF3A" : "var(--wos-ink)"}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />}
    </svg>
  );
}

export function PillarTag({ pillar }: { pillar: Pillar }) {
  return (
    <span className="rounded-[6px] border border-line px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
      {PILLAR_LABEL[pillar]}
    </span>
  );
}

export function Wordmark() {
  return (
    <div className="flex items-center gap-2">
      <span className="display text-[22px]">Workman</span>
      <span className="h-[6px] w-6 rounded-sm bg-volt" aria-hidden />
    </div>
  );
}
