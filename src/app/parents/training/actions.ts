"use server";

import { currentParent } from "@/lib/acting";
import { backToPlan, checkYouTube, putWorkoutAway, saveWorkoutAs, type SaveInput, type SaveResult, type VideoCheck } from "@/lib/training/edit";

export async function checkVideo(id: string): Promise<VideoCheck> {
  if (!(await currentParent())) return { ok: false, error: "Parents only." };
  return checkYouTube(id);
}

export async function saveWorkout(input: SaveInput): Promise<SaveResult> {
  const me = await currentParent();
  if (!me) return { ok: false, error: "Parents only." };
  return saveWorkoutAs(me.id, input);
}

export async function putAway(id: string, away: boolean) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await putWorkoutAway(id, away);
}

export async function backToOriginal(personId: string, sessionKey: string) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await backToPlan(personId, sessionKey);
}
