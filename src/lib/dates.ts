// The family lives in Mountain time; "today" is always the Denver calendar day.
export const TZ = "America/Denver";

export function todayISO(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
}

export function weekdayIndex(now = new Date()): number {
  const d = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(d);
}

export function hourNow(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hour12: false }).format(now)) % 24;
}

export function longDate(now = new Date()): { weekday: string; date: string } {
  return {
    weekday: new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long" }).format(now),
    date: new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "long", day: "numeric" }).format(now),
  };
}

/** Monday of the current Denver week, used as the completion date for weekly jobs. */
export function weekStartISO(now = new Date()): string {
  const iso = todayISO(now);
  const d = new Date(`${iso}T12:00:00Z`);
  const back = (weekdayIndex(now) + 6) % 7;
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

/** ISO timestamp offset from now by hours (negative = past). */
export function hoursFromNow(h: number, now = new Date()): string {
  return new Date(now.getTime() + h * 3600 * 1000).toISOString();
}
