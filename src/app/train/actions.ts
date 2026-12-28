"use server";

import { revalidatePath } from "next/cache";
import { canActFor, currentParent } from "@/lib/acting";
import { notify } from "@/lib/push";
import { store } from "@/lib/store";
import { todayISO } from "@/lib/dates";
import { better, fmt, parseMark, sessionByKey } from "@/lib/training/engine";
import { athleteFor } from "@/lib/training/load";
import { programByKey } from "@/lib/training/programs";
import type { Block } from "@/lib/training/types";
import { BODIES, training, type Body } from "@/lib/training/store";

export type LogResult = { ok: true; prs: string[] } | { ok: false; error: string };

export async function logTraining(input: {
  personId: string;
  sessionKey: string;
  effort: number | null;
  body: string | null;
  minutes: number | null;
  note: string | null;
  marks: Record<string, string>;
}): Promise<LogResult> {
  if (!(await canActFor(input.personId))) return { ok: false, error: "Enter your PIN first." };
  const athlete = await athleteFor(input.personId);
  if (!athlete) return { ok: false, error: "No training plan yet. Ask Mom or Dad." };
  // A kid's own workout isn't in the plan: its key carries the day, and it's saved by name.
  const mine = input.sessionKey.match(/^mine-(\d{4}-\d{2}-\d{2})-[a-z0-9]{1,8}$/);
  if (mine && mine[1] !== todayISO()) return { ok: false, error: "That workout was for another day. Start a new one." };
  const hit = mine
    ? { week: athlete.week, session: { key: input.sessionKey, title: "My own workout", blocks: [] as Block[] } }
    : sessionByKey(athlete.program, input.sessionKey, athlete.plan.startedOn);
  if (!hit) return { ok: false, error: "That session isn't in your plan." };
  const daily = input.sessionKey.match(/-daily-(\d{4}-\d{2}-\d{2})$/)?.[1];
  if (daily && daily !== todayISO()) return { ok: false, error: "Daily touches log for today only." };

  const effort = input.effort && input.effort >= 1 && input.effort <= 10 ? Math.round(input.effort) : null;
  const body = BODIES.includes(input.body as Body) ? (input.body as Body) : null;
  const minutes = input.minutes && input.minutes > 0 && input.minutes <= 300 ? Math.round(input.minutes) : null;
  const note = input.note?.trim().slice(0, 500) || null;

  const tested = new Set(hit.session.blocks.flatMap((b) => b.items.map((i) => i.test)).filter(Boolean));
  const marks: { metricKey: string; value: number }[] = [];
  const prs: string[] = [];
  for (const metric of athlete.program.metrics) {
    if (!tested.has(metric.key)) continue;
    const v = parseMark(metric, input.marks[metric.key] ?? "");
    if (v === null) continue;
    marks.push({ metricKey: metric.key, value: v });
    // Compare against marks from other sessions, so editing today's test doesn't count as a new best.
    const others = (athlete.bests.find((b) => b.metric.key === metric.key)?.history ?? []).filter((h) => h.sessionKey !== input.sessionKey);
    const prior = others.reduce<number | null>((acc, h) => (acc === null || better(metric, h.value, acc) ? h.value : acc), null);
    if (prior !== null && better(metric, v, prior)) prs.push(`${metric.label} ${fmt(metric, v)}`);
  }

  const me = await store.me();
  await training.logSession({
    planId: athlete.plan.id,
    personId: input.personId,
    sessionKey: input.sessionKey,
    effort,
    body,
    minutes,
    note,
    doneBy: me?.id ?? input.personId,
    marks,
    title: mine || input.sessionKey.startsWith("own-") ? hit.session.title.slice(0, 80) : undefined,
  });

  const people = await store.people();
  const kid = people.find((p) => p.id === input.personId);
  const parents = people.filter((p) => p.role === "parent" && p.id !== me?.id).map((p) => p.id);
  if (kid && body === "pain")
    await notify(parents, {
      title: `${kid.displayName} flagged pain`,
      body: `After ${hit.session.title}${note ? `: "${note}"` : ""}. Worth a check-in before the next session.`,
      url: "/parents/training",
    });
  else if (kid && prs.length)
    await notify(parents, { title: `${kid.displayName} set a new best`, body: prs.join(" · "), url: "/parents/training" });

  revalidatePath("/", "layout");
  return { ok: true, prs };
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
