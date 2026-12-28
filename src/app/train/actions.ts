"use server";

import { revalidatePath } from "next/cache";
import { canActFor, currentParent } from "@/lib/acting";
import { getDays } from "@/lib/board";
import { todayISO } from "@/lib/dates";
import { finishDayIfDone } from "@/lib/day-done";
import { store } from "@/lib/store";
import { athleteFor } from "@/lib/training/load";
import { programByKey } from "@/lib/training/programs";
import { recordTraining, type LogResult, type RecordInput } from "@/lib/training/record";
import { training } from "@/lib/training/store";
import { trainingToday, type TodayPart } from "@/lib/training/today";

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

export type FinishInput = Pick<RecordInput, "personId" | "effort" | "body" | "note" | "marks"> & {
  /** The day it was started on, so a page left open overnight can't fill in the wrong day. */
  date: string;
  /** The moves ticked, as "block.move". */
  ticked: string[];
};

async function todayFor(personId: string) {
  const [days, a] = await Promise.all([getDays(), athleteFor(personId)]);
  const day = days.find((d) => d.person.id === personId);
  return { a, today: day ? trainingToday(a, day.items) : null };
}

/** Save today's workout: every finished part is logged or checked off. Parts still open stay open. */
export async function finishToday(input: FinishInput): Promise<LogResult> {
  if (!(await canActFor(input.personId))) return { ok: false, error: "Enter your PIN first." };
  if (input.date !== todayISO()) return { ok: false, error: "That was another day's workout. Go back and start today's." };
  const { today } = await todayFor(input.personId);
  if (!today) return { ok: false, error: "There's nothing to do today. Enjoy the rest!" };
  const ticked = new Set(input.ticked);
  const whole = (p: TodayPart) => p.keys.every((k) => ticked.has(k));

  const jobs = new Set(today.parts.flatMap((p) => p.jobs.filter((j) => !j.done && (j.key ? ticked.has(j.key) : whole(p))).map((j) => j.id)));
  // The workout goes last, so the day only finishes once.
  const logs = today.parts.filter((p) => p.sessionKey && !p.done && whole(p)).sort((x, y) => Number(x.kind === "plan") - Number(y.kind === "plan"));
  if (!jobs.size && !logs.length) return { ok: false, error: "Finish one whole part first, then save it." };

  const me = await store.me();
  for (const r of await store.responsibilities()) if (jobs.has(r.id)) await store.setDone(r, true, me?.id ?? input.personId);
  const prs: string[] = [];
  for (const [i, p] of logs.entries()) {
    // One sore knee is one heads-up to Mom and Dad, not one for each part.
    const last = i === logs.length - 1;
    const r = await recordTraining({ personId: input.personId, sessionKey: p.sessionKey!, effort: input.effort, body: last ? input.body : null, minutes: p.minutes, note: last ? input.note : null, marks: input.marks });
    if (!r.ok) return r;
    prs.push(...r.prs);
  }
  if (!logs.length) await finishDayIfDone(input.personId);
  revalidatePath("/", "layout");
  return { ok: true, prs };
}

/** Take back what was saved today: the workout, the every-day routine and the fitness jobs. */
export async function undoToday(personId: string) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  const { a, today } = await todayFor(personId);
  if (!today) return;
  const keys = new Set(today.parts.map((p) => p.sessionKey));
  for (const l of a?.recent ?? []) if (l.onDate === todayISO() && keys.has(l.sessionKey)) await training.undoSession(a!.plan.id, l.sessionKey);
  const jobs = new Set(today.parts.flatMap((p) => p.jobs.filter((j) => j.done).map((j) => j.id)));
  const me = await store.me();
  for (const r of await store.responsibilities()) if (jobs.has(r.id)) await store.setDone(r, false, me?.id ?? personId);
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
