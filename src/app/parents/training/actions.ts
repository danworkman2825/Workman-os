"use server";

import { revalidatePath } from "next/cache";
import { currentParent } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { store } from "@/lib/store";
import { slotOf } from "@/lib/training/customize";
import { sessionByKey } from "@/lib/training/engine";
import { athletes } from "@/lib/training/load";
import { cleanBlocks, flatItems, moveKey, type Video } from "@/lib/training/moves";
import { workouts } from "@/lib/training/workouts";

export type VideoCheck = { ok: true; title: string | null; sure: boolean } | { ok: false; error: string };

/** Ask YouTube whether this video exists and is allowed to play inside other apps. */
export async function checkVideo(id: string): Promise<VideoCheck> {
  if (!(await currentParent())) return { ok: false, error: "Parents only." };
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return { ok: false, error: "That doesn't look like a YouTube link." };
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { signal: AbortSignal.timeout(6000), cache: "no-store" });
    if (r.ok) {
      const j = (await r.json()) as { title?: unknown };
      return { ok: true, title: typeof j.title === "string" ? j.title.slice(0, 200) : null, sure: true };
    }
    if (r.status === 401 || r.status === 403) return { ok: false, error: "The owner of this video doesn't let it play in other apps. Try another one." };
    if (r.status === 400 || r.status === 404) return { ok: false, error: "YouTube can't find that video. It may be private or deleted." };
  } catch {}
  // YouTube didn't answer. Don't block a good link over it; the preview shows whether it plays.
  return { ok: true, title: null, sure: false };
}

export type SaveInput = {
  /** Kids it's for. Changing a plan workout is always one kid. */
  personIds: string[];
  /** Set when changing a workout already saved, or one from the plan. */
  workoutId?: string;
  sessionKey?: string;
  scope: "week" | "on";
  title: string;
  minutes: number;
  focus: string;
  days: number[];
  blocks: unknown;
  /** Videos by move name: a video, or null when it was taken off. Only the ones that changed. */
  videos: Record<string, Video | null>;
};
export type SaveResult = { ok: true } | { ok: false; error: string };

export async function saveWorkout(input: SaveInput): Promise<SaveResult> {
  const me = await currentParent();
  if (!me) return { ok: false, error: "Parents only." };
  const title = String(input.title ?? "").trim().slice(0, 80);
  const focus = String(input.focus ?? "").trim().slice(0, 160);
  const minutes = Math.round(Number(input.minutes));
  const blocks = cleanBlocks(input.blocks);
  const days = [...new Set((input.days ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (!title) return { ok: false, error: "Give the workout a name." };
  if (!blocks.length) return { ok: false, error: "Add at least one move." };
  if (!(minutes >= 1 && minutes <= 180)) return { ok: false, error: "Minutes should be between 1 and 180." };

  const kids = new Set((await store.people()).filter((p) => p.role !== "parent").map((p) => p.id));
  const personIds = [...new Set(input.personIds)].filter((id) => kids.has(id));
  const all = await workouts.all();

  if (input.workoutId) {
    const w = all.find((x) => x.id === input.workoutId && !x.slot);
    if (!w) return { ok: false, error: "That workout isn't there anymore." };
    await workouts.update(w.id, { title, focus, minutes, blocks, days });
  } else if (input.sessionKey) {
    const personId = personIds[0];
    const a = (await athletes()).get(personId);
    const hit = a && sessionByKey(a.program, input.sessionKey, a.plan.startedOn);
    const at = a && slotOf(a.program, input.sessionKey);
    if (!a || !hit || !at) return { ok: false, error: "That workout isn't in the plan anymore." };
    const week = at.week ?? hit.week.n;
    const s = hit.session;
    // Only adding videos? Then the plan stays the plan, and keeps getting harder on its own.
    const same = s.title === title && s.focus === focus && s.minutes === minutes && JSON.stringify(cleanBlocks(s.blocks)) === JSON.stringify(blocks);
    if (!same) {
      const toWeek = input.scope === "on" ? null : week;
      const twin = all.find((w) => w.personId === personId && !w.archived && w.programKey === a.program.key && w.slot === at.slot && w.fromWeek === week && w.toWeek === toWeek);
      if (twin) await workouts.update(twin.id, { title, focus, minutes, blocks });
      else await workouts.create({ personId, title, focus, minutes, blocks, days: [], startOn: todayISO(), programKey: a.program.key, slot: at.slot, fromWeek: week, toWeek }, me.id);
    }
  } else {
    if (!personIds.length) return { ok: false, error: "Pick who it's for." };
    for (const personId of personIds)
      await workouts.create({ personId, title, focus, minutes, blocks, days, startOn: todayISO(), programKey: null, slot: null, fromWeek: null, toWeek: null }, me.id);
  }

  const used = new Set(flatItems({ blocks }).map((i) => moveKey(i.name)));
  for (const [key, v] of Object.entries(input.videos ?? {})) {
    if (!used.has(key)) continue;
    if (!v) await workouts.setVideo(key, null);
    else if (/^[A-Za-z0-9_-]{11}$/.test(v.id)) {
      const start = Number.isInteger(v.start) && v.start! > 0 ? v.start : null;
      const end = Number.isInteger(v.end) && v.end! > (start ?? 0) ? v.end : null;
      await workouts.setVideo(key, { id: v.id, title: v.title?.slice(0, 200) ?? null, start, end });
    }
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Put a workout away, or bring it back. Nothing is deleted, and finished ones stay in the log. */
export async function putAway(id: string, away: boolean) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await workouts.update(id, { archived: away });
  revalidatePath("/", "layout");
}

/** Go back to the plan's own version from this week on. Past weeks keep what was done. */
export async function backToOriginal(personId: string, sessionKey: string) {
  if (!(await currentParent())) throw new Error("Parents only.");
  const a = (await athletes()).get(personId);
  const hit = a && sessionByKey(a.program, sessionKey, a.plan.startedOn);
  const at = a && slotOf(a.program, sessionKey);
  if (!a || !hit || !at) return;
  const week = at.week ?? hit.week.n;
  for (const w of await workouts.all()) {
    if (w.personId !== personId || w.archived || w.programKey !== a.program.key || w.slot !== at.slot) continue;
    if (w.fromWeek! > week || (w.toWeek !== null && w.toWeek < week)) continue;
    await workouts.update(w.id, w.fromWeek! < week ? { toWeek: week - 1 } : { archived: true });
  }
  revalidatePath("/", "layout");
}
