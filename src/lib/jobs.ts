import type { Part, Responsibility } from "./types";

/**
 * When a job is due. `days` is a set of weekdays (0=Sun..6=Sat).
 *   morning / afternoon / evening: null = every day.
 *   weekly ("Any time"): with days, it's due any time on those days; null = once a week, any day.
 */
type When = Pick<Responsibility, "part" | "days">;

export const PARTS: Part[] = ["morning", "afternoon", "evening", "weekly"];
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
export const DEFAULT_JOB_POINTS = 1;
export const JOB_POINTS_MIN = 0;
export const JOB_POINTS_MAX = 100;

/** Whole points from 0 to 100, or null when the value isn't usable. */
export function cleanPoints(n: unknown): number | null {
  const v = typeof n === "number" ? n : typeof n === "string" && n.trim() !== "" ? Number(n) : NaN;
  if (!Number.isInteger(v) || v < JOB_POINTS_MIN || v > JOB_POINTS_MAX) return null;
  return v;
}

/** " (5 pts)" when a job isn't the usual 1 point. */
export function pointsTag(points: number) {
  return points !== DEFAULT_JOB_POINTS ? ` (${points} pts)` : "";
}
export const SCHOOL_DAYS = [1, 2, 3, 4, 5];
export const WEEKENDS = [0, 6];
const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every((d) => b.includes(d));

/** Done once in the week, whichever day suits. Never counts against a single day. */
export const isOnceAWeek = (r: When) => r.part === "weekly" && !r.days;

/** Is this job on the list for a calendar day (YYYY-MM-DD)? Days before it was set up this way don't count. */
export function dueOn(r: When & Pick<Responsibility, "since">, day: string): boolean {
  if (isOnceAWeek(r)) return true;
  if (r.since && day < r.since) return false;
  return !r.days || r.days.includes(new Date(`${day}T12:00:00Z`).getUTCDay());
}

/** Clean up days from a form or an agent: sorted, no repeats, and "all seven" stored as every day. */
export function cleanDays(part: Part, days: number[] | null): number[] | null {
  if (!days) return null;
  const out = [...new Set(days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
  if (!out.length) return null;
  return out.length === 7 && part !== "weekly" ? null : out;
}

export function daysLabel(days: number[] | null): string {
  if (!days || days.length === 7) return "Every day";
  if (sameDays(days, SCHOOL_DAYS)) return "School days";
  if (sameDays(days, WEEKENDS)) return "Weekends";
  return days.length === 1 ? DAY_NAMES[days[0]] : days.map((d) => SHORT[d]).join(", ");
}

const PART_WORD: Record<Part, string> = { morning: "Morning", afternoon: "After school", evening: "Evening", weekly: "Any time" };
export const partWord = (p: Part) => PART_WORD[p];

/** "Evening · Mon, Wed, Fri" */
export const whenLabel = (r: When) => (isOnceAWeek(r) ? "Once a week · Any day" : `${PART_WORD[r.part]} · ${daysLabel(r.days)}`);

/** Which open job to show first: this part of the day (after school comes before evening), then the rest of today, then training, then the week's. */
export function nextUp<T extends When & { done: boolean; fitness: boolean }>(items: T[], now: Part): T | undefined {
  const left = items.filter((i) => !i.done);
  const open = left.filter((i) => !i.fitness);
  return (
    (now === "evening" ? open.find((i) => i.part === "afternoon") : undefined) ??
    open.find((i) => i.part === now) ??
    open.find((i) => !isOnceAWeek(i)) ??
    left.find((i) => i.fitness && !isOnceAWeek(i)) ??
    left[0]
  );
}
