import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { Pillar } from "@/lib/types";
import { PILLAR_LABEL } from "@/lib/types";

/**
 * A person's initials. With `color` (their calendar color) the circle is a soft tint of it,
 * so everyone is recognizable at a glance; without, a neutral circle.
 */
export function Avatar({ initials, size = 56, done = false, color }: { initials: string; size?: number; done?: boolean; color?: string }) {
  const style: React.CSSProperties = { width: size, height: size, fontSize: size * 0.38 };
  if (color) Object.assign(style, { background: `color-mix(in srgb, ${color} 18%, var(--wos-card))`, color, boxShadow: `inset 0 0 0 2px color-mix(in srgb, ${color} 35%, transparent)` });
  return (
    <div
      className={`relative grid flex-none place-items-center rounded-full font-display font-extrabold ${color ? "" : done ? "bg-inv text-oninv" : "bg-soft text-ink"}`}
      style={style}
      aria-hidden
    >
      {initials}
      {done && color && (
        <span className="absolute -bottom-0.5 -right-0.5 grid h-[38%] w-[38%] place-items-center rounded-full bg-volt text-onvolt ring-2 ring-card">
          <svg viewBox="0 0 16 16" className="h-[70%] w-[70%]"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      )}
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

/** The WORKMAN wordmark: 900 italic caps with a volt tab. */
export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="brand" style={{ fontSize: size }}>Workman</span>
      <span className="h-[6px] w-6 rounded-sm bg-volt" aria-hidden />
    </div>
  );
}

export function PillarPill({ letter }: { letter: string }) {
  return (
    <span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-[6px] border-[1.5px] border-ink text-[11px] font-black">
      {letter}
    </span>
  );
}

/** Segmented progress: one bar per job, in the person's color (or ink). Long lists become one bar. */
export function Segments({ done, total, color, track = "var(--wos-soft)", height = 6 }: { done: number; total: number; color?: string; track?: string; height?: number }) {
  const fill = color ?? "var(--wos-ink)";
  if (total > 24) {
    return (
      <div className="overflow-hidden rounded-full" style={{ height, background: track }} aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: fill }} />
      </div>
    );
  }
  return (
    <div className="flex gap-[4px]" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className="flex-1 rounded-full" style={{ height, background: i < done ? fill : track }} />
      ))}
    </div>
  );
}

/** Volt progress bar. On the pine card by default. */
export function VoltBar({ pct, dark = true }: { pct: number; dark?: boolean }) {
  return (
    <div className={`h-[10px] overflow-hidden rounded-full ${dark ? "bg-white/15" : "bg-soft"}`}>
      <div className="h-full rounded-full bg-volt" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Card({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`rounded-card border border-line bg-card ${className}`}>{children}</section>;
}

/** The one featured card per screen: deep pine in both themes. */
export function InkCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-[22px] bg-pine text-[#f9faf6] ${className}`}>{children}</section>;
}

/** A line icon in a soft tinted square. */
export function Puck({ icon: I, tone, size = 44 }: { icon: LucideIcon; tone: string; size?: number }) {
  return (
    <span
      className="grid flex-none place-items-center rounded-[12px]"
      style={{ width: size, height: size, color: tone, background: `color-mix(in srgb, ${tone} 15%, transparent)` }}
      aria-hidden
    >
      <I size={size * 0.48} strokeWidth={2} />
    </span>
  );
}

/** A tappable row card: icon, title, one line under it, chevron. With `pct`, a progress bar too. */
export function Shortcut({ href, icon, tone, title, sub, pct, className = "" }: { href: string; icon: LucideIcon; tone: string; title: string; sub: string; pct?: number; className?: string }) {
  return (
    <Link href={href} className={`flex items-center gap-3.5 rounded-card border border-line bg-card p-4 transition active:scale-[0.98] ${className}`}>
      <Puck icon={icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold">{title}</span>
        <span className="block truncate text-[14px] text-muted">{sub}</span>
        {pct !== undefined && (
          <span className="mt-2 block h-2 overflow-hidden rounded-full bg-soft" aria-hidden>
            <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: tone }} />
          </span>
        )}
      </span>
      <ChevronRight size={20} className="flex-none text-muted" aria-hidden />
    </Link>
  );
}

/** A section heading with an optional link or count on the right. */
export function SectionHead({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="display text-[24px]">{title}</h2>
      {right}
    </div>
  );
}

/** Pick a person's color everywhere (same as the calendar). */
export { colorFor } from "@/lib/calendar/colors";

/** Tones for icon squares, readable on light and dark. */
export const TONE = {
  green: "#1f9e6e",
  amber: "#d99215",
  violet: "#8560e2",
  blue: "#4889dc",
  coral: "#e0664f",
  teal: "#219a9a",
} as const;
