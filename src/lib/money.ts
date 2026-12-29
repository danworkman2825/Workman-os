import type { Earned } from "./types";

/** What each person has earned from $ gigs, all added up. */
export function earnedTotals(earned: Earned[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const e of earned) m.set(e.personId, (m.get(e.personId) ?? 0) + e.cents);
  return m;
}
