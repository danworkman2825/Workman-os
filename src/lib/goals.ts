import type { Goal } from "./types";

/** Where the shared family goal stands. Everyone's jobs and gig points fill it. */
export type FamilyGoal = { id: string; title: string; detail: string | null; points: number; target: number; left: number; pct: number; full: boolean };

/** The family goal with its points, or null when there isn't one with a points target. */
export function familyGoalProgress(goals: Goal[], points: Map<string, number>): FamilyGoal | null {
  const g = goals.find((x) => x.personId === null && x.targetPoints);
  if (!g?.targetPoints) return null;
  const target = g.targetPoints;
  const got = Math.min(points.get(g.id) ?? g.bonusPoints, target);
  // Rounded down so it never says 100% before it's full.
  return { id: g.id, title: g.title, detail: g.detail, points: got, target, left: target - got, pct: Math.floor((got / target) * 100), full: got >= target };
}

export const num = (n: number) => n.toLocaleString("en-US");
