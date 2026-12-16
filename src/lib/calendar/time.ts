import { TZ } from "../dates";

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

/** Minutes Denver is ahead of UTC at this instant (negative: -420 in winter). */
function offsetMinutes(d: Date): number {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUTC - Math.floor(d.getTime() / 1000) * 1000) / 60000);
}

/** Denver wall clock → instant. day = YYYY-MM-DD, time = HH:MM (or HH:MM:SS). */
export function denverToDate(day: string, time = "00:00"): Date {
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh || 0, mm || 0, ss || 0);
  let t = guess - offsetMinutes(new Date(guess)) * 60000;
  t = guess - offsetMinutes(new Date(t)) * 60000; // settle across a DST edge
  return new Date(t);
}

/** Instant → Denver YYYY-MM-DD */
export function denverDay(d: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(typeof d === "string" ? new Date(d) : d);
}

/** Instant → Denver HH:MM (24h, for <input type=time>) */
export function denverHM(d: Date | string): string {
  const p = Object.fromEntries(partsFmt.formatToParts(typeof d === "string" ? new Date(d) : d).map((x) => [x.type, x.value]));
  return `${String(+p.hour % 24).padStart(2, "0")}:${p.minute}`;
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday */
export function weekdayOf(day: string): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

export function timeLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" })
    .format(new Date(iso)).replace(":00", "").replace(" AM", "a").replace(" PM", "p");
}

export function dayLabel(day: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts }).format(new Date(`${day}T12:00:00Z`));
}

/** Current time in ms. A function so server components can read the clock once per render. */
export function nowMs() {
  return Date.now();
}
