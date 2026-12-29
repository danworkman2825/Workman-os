"use server";

import { currentParent } from "@/lib/acting";
import { backToPlan, bringBack, checkYouTube, putWorkoutAway, removeFromPlan, saveWorkoutAs, type SaveInput, type SaveResult, type VideoCheck } from "@/lib/training/edit";

export async function checkVideo(id: string): Promise<VideoCheck> {
  if (!(await currentParent())) return { ok: false, error: "Parents only." };
  return checkYouTube(id);
}

export async function saveWorkout(input: SaveInput): Promise<SaveResult> {
  const me = await currentParent();
  if (!me) return { ok: false, error: "Parents only." };
  return saveWorkoutAs(me.id, input);
}

/** Take a workout out: one a parent built, or one from the plan. Both can be brought back. */
export async function removeWorkout(personId: string, what: { workoutId: string } | { sessionKey: string }) {
  const me = await currentParent();
  if (!me) throw new Error("Parents only.");
  if ("workoutId" in what) await putWorkoutAway(what.workoutId, true);
  else await removeFromPlan(me.id, personId, what.sessionKey);
}

export async function restoreWorkout(id: string) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await bringBack(id);
}

export async function backToOriginal(personId: string, sessionKey: string) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await backToPlan(personId, sessionKey);
}
