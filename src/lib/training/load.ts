import "server-only";
import { addDaysISO, buildAthlete, type Athlete } from "./engine";
import { training } from "./store";
import { todayISO } from "@/lib/dates";

/** Every active athlete in the family, keyed by person id. */
export async function athletes(): Promise<Map<string, Athlete>> {
  const [plans, logs, marks] = await Promise.all([training.plans(), training.logs(addDaysISO(todayISO(), -200)), training.marks()]);
  const out = new Map<string, Athlete>();
  for (const plan of plans) {
    const a = buildAthlete(plan, logs, marks);
    if (a) out.set(plan.personId, a);
  }
  return out;
}

export async function athleteFor(personId: string) {
  return (await athletes()).get(personId) ?? null;
}
