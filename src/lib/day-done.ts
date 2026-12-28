import "server-only";
import { todayISO } from "./dates";
import { hatchToday } from "./games/hatches";
import { dueOn, isOnceAWeek } from "./jobs";
import { notify } from "./push";
import { store } from "./store";
import { workoutToday } from "./training/engine";
import { athleteFor } from "./training/load";

/**
 * Called after a job is checked off or a workout is logged. If that was the last thing for today (every job due,
 * fitness jobs included, and the workout on a workout day), a little one's egg hatches and the parents hear about it.
 */
export async function finishDayIfDone(personId: string) {
  const [people, resp, doneIds] = await Promise.all([store.people(), store.responsibilities(), store.doneIds()]);
  // Today's jobs only: set-day jobs count on their own days, once-a-week ones don't count.
  const daily = resp.filter((r) => r.personId === personId && !isOnceAWeek(r) && dueOn(r, todayISO()));
  if (!daily.length || !daily.every((r) => doneIds.has(r.id))) return;
  if (workoutToday(await athleteFor(personId))?.done === false) return;
  const kid = people.find((p) => p.id === personId);
  if (!kid) return;
  // The games must never block a check-off.
  await hatchToday(kid).catch(() => {});
  const parents = people.filter((p) => p.role === "parent").map((p) => p.id);
  await notify(parents, { title: `${kid.displayName} closed the ring`, body: "Everything done today. Tell them you noticed.", url: "/" });
}
