"use server";

import { revalidatePath } from "next/cache";
import { canActFor, currentParent } from "@/lib/acting";
import { athleteFor } from "@/lib/training/load";
import { programByKey } from "@/lib/training/programs";
import { recordTraining, type LogResult, type RecordInput } from "@/lib/training/record";
import { training } from "@/lib/training/store";

export async function logTraining(input: RecordInput): Promise<LogResult> {
  if (!(await canActFor(input.personId))) return { ok: false, error: "Enter your PIN first." };
  return recordTraining(input);
}

export async function undoTraining(personId: string, sessionKey: string) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  const athlete = await athleteFor(personId);
  if (!athlete) return;
  await training.undoSession(athlete.plan.id, sessionKey);
  revalidatePath("/", "layout");
}

export async function savePlan(form: FormData) {
  if (!(await currentParent())) throw new Error("Parents only.");
  const personId = String(form.get("personId") ?? "");
  const programKey = String(form.get("programKey") ?? "");
  const startedOn = String(form.get("startedOn") ?? "");
  const days = form.getAll("days").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!personId || !programByKey(programKey) || !/^\d{4}-\d{2}-\d{2}$/.test(startedOn)) return;
  // Week 1 always starts on a Monday so weeks line up with the rest of the app.
  const d = new Date(`${startedOn}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  await training.savePlan({ personId, programKey, startedOn: d.toISOString().slice(0, 10), days: [...new Set(days)].sort() });
  revalidatePath("/", "layout");
}

export async function stopPlan(planId: string) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await training.setPlanActive(planId, false);
  revalidatePath("/", "layout");
}
