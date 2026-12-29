import "server-only";
import { revalidatePath } from "next/cache";
import { todayISO } from "@/lib/dates";
import { finishDayIfDone } from "@/lib/day-done";
import { dueOn, isOnceAWeek } from "@/lib/jobs";
import { notify } from "@/lib/push";
import { store } from "@/lib/store";
import { better, fmt, parseMark, sessionByKey } from "./engine";
import { athleteFor } from "./load";
import { BODIES, training, type Body } from "./store";
import { coversJob } from "./today";
import type { Block } from "./types";

export type LogResult = { ok: true; prs: string[] } | { ok: false; error: string };
export type RecordInput = {
  personId: string;
  sessionKey: string;
  effort: number | null;
  body: string | null;
  minutes: number | null;
  note: string | null;
  marks: Record<string, string>;
};

/**
 * Put a finished workout on the kid's plan. Callers check who's asking first.
 * `gym` comes from a set-by-set session, which knows its own day and name.
 */
export async function recordTraining(input: RecordInput, gym?: { onDate: string; title: string }): Promise<LogResult> {
  const athlete = await athleteFor(input.personId);
  if (!athlete) return { ok: false, error: "No training plan yet. Ask Mom or Dad." };
  // A kid's own workout isn't in the plan: its key carries the day, and it's saved by name.
  const mine = input.sessionKey.match(/^mine-(\d{4}-\d{2}-\d{2})-[a-z0-9]{1,8}$/);
  if (mine && mine[1] !== (gym?.onDate ?? todayISO())) return { ok: false, error: "That workout was for another day. Start a new one." };
  const hit = mine
    ? { week: athlete.week, session: { key: input.sessionKey, title: gym?.title ?? "My own workout", blocks: [] as Block[] } }
    : sessionByKey(athlete.program, input.sessionKey, athlete.plan.startedOn);
  if (!hit) return { ok: false, error: "That session isn't in your plan." };
  const daily = input.sessionKey.match(/-daily-(\d{4}-\d{2}-\d{2})$/)?.[1];
  if (daily && daily !== todayISO()) return { ok: false, error: "The everyday routine logs for today only." };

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
    onDate: gym?.onDate,
    title: mine || input.sessionKey.startsWith("own-") ? hit.session.title.slice(0, 80) : undefined,
  });

  const people = await store.people();
  const kid = people.find((p) => p.id === input.personId);
  const parents = people.filter((p) => p.role === "parent" && p.id !== me?.id).map((p) => p.id);
  if (kid && body === "pain")
    await notify(parents, {
      title: `${kid.displayName} flagged pain`,
      body: `After ${hit.session.title}${note ? `: "${note}"` : ""}. Worth a check-in before the next session.`,
      url: "/parents/training/progress",
    });
  else if (kid && prs.length)
    await notify(parents, { title: `${kid.displayName} set a new best`, body: prs.join(" · "), url: "/parents/training/progress" });

  // A job that's the same work ("20 min of soccer") is done too, so nobody does it twice.
  if ((gym?.onDate ?? todayISO()) === todayISO()) {
    const [jobs, doneIds] = await Promise.all([store.responsibilities(), store.doneIds()]);
    for (const j of jobs)
      if (j.personId === input.personId && j.fitness && !isOnceAWeek(j) && dueOn(j, todayISO()) && !doneIds.has(j.id) && !mine && coversJob(athlete.program, daily ? "daily" : "plan", j.title))
        await store.setDone(j, true, me?.id ?? input.personId);
  }

  // A workout can be the last thing of the day. Saving the same one again doesn't count twice.
  const again = athlete.recent.some((l) => l.sessionKey === input.sessionKey);
  if (!again && (gym?.onDate ?? todayISO()) === todayISO()) await finishDayIfDone(input.personId);

  revalidatePath("/", "layout");
  return { ok: true, prs };
}

