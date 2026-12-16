import { TZ, todayISO } from "@/lib/dates";

/** Minutes the Denver clock is ahead of UTC at a given instant (negative: -420 or -360). */
function denverOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUTC = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUTC - at.getTime()) / 60000);
}

/** "2026-12-17" + "17:30" in Denver time -> ISO instant. Returns null for bad input. */
export function denverToISO(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  if (hh > 23 || mm > 59) return null;
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  if (guess.getUTCMonth() !== m - 1 || guess.getUTCDate() !== d) return null;
  // Correct by the offset that applies at (approximately) that moment; twice handles DST edges.
  let t = guess.getTime() - denverOffsetMinutes(guess) * 60000;
  t = guess.getTime() - denverOffsetMinutes(new Date(t)) * 60000;
  return new Date(t).toISOString();
}

/** Start of a Denver calendar day as an ISO instant. */
export function denverDayStart(date: string): string {
  return denverToISO(date, "00:00")!;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function fmtWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** The "right now" block Jarvis gets with every message: date, time and the next 7 days, all in Denver time. */
export function nowContext(now = new Date()): string {
  const today = todayISO(now);
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(now);
  const week = Array.from({ length: 8 }, (_, i) => {
    const d = addDays(today, i);
    const name = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(new Date(`${d}T12:00:00Z`));
    return `${name} ${d}${i === 0 ? " (today)" : i === 1 ? " (tomorrow)" : ""}`;
  }).join("; ");
  return `Now: ${clock} (Mountain time). Next days: ${week}.`;
}
