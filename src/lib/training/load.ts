import "server-only";
import { cache } from "react";
import { addDaysISO, buildAthlete, type Athlete } from "./engine";
import { training } from "./store";
import { workouts } from "./workouts";
import { todayISO } from "@/lib/dates";

/** Every active athlete in the family, keyed by person id. One screen asks more than once, so it loads once per request. */
export const athletes = cache(async (): Promise<Map<string, Athlete>> => {
  const [plans, logs, marks, built] = await Promise.all([training.plans(), training.logs(addDaysISO(todayISO(), -200)), training.marks(), workouts.all()]);
  const out = new Map<string, Athlete>();
  for (const plan of plans) {
    const a = buildAthlete(plan, logs, marks, todayISO(), built);
    if (a) out.set(plan.personId, a);
  }
  return out;
});

export async function athleteFor(personId: string) {
  return (await athletes()).get(personId) ?? null;
}
