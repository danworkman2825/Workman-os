"use server";

import { revalidatePath } from "next/cache";
import { todayISO } from "@/lib/dates";
import { saveDraft, type DraftSave } from "@/lib/draft";
import { cleanDays, PARTS } from "@/lib/jobs";
import { store } from "@/lib/store";

export type Confirm = { parentId: string; pin: string } | null;
export type LineupForm = {
  startsTomorrow: boolean;
  /** Days until the "draft again" nudge, or null for none. */
  againIn: number | null;
  moves: DraftSave["moves"];
  added: DraftSave["added"];
};
export type GigForm = { title: string; dollars: string; points: string; person: string | null; repeats: boolean };
export type SaveResult = { ok: true } | { ok: false; reason: string; pin?: true };

const plus = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** A parent on their own phone just taps. Anyone else (the kitchen iPad) needs a parent's PIN; the database checks it again. */
async function save(d: Omit<DraftSave, "parentId" | "pin">, by: Confirm): Promise<SaveResult> {
  const parent = (await store.me())?.role === "parent";
  if (!parent && !by) return { ok: false, reason: "A parent needs to enter their PIN.", pin: true };
  try {
    const ok = await saveDraft({ ...d, parentId: by ? String(by.parentId) : null, pin: by ? String(by.pin).slice(0, 12) : null }, parent);
    if (!ok) return { ok: false, reason: "Not quite. Try again.", pin: true };
  } catch (e) {
    console.error("draft save failed", e);
    return { ok: false, reason: "That didn't save. Check your connection and try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function startLineup(form: LineupForm, by: Confirm): Promise<SaveResult> {
  const today = todayISO();
  const kids = new Set((await store.people()).filter((p) => p.role !== "parent").map((p) => p.id));
  const moves = form.moves.slice(0, 200).map((m) => ({ id: String(m.id), person: String(m.person) }));
  const added = form.added.slice(0, 50).map((a) => ({ title: String(a.title).trim().slice(0, 80), person: String(a.person), part: a.part, days: cleanDays(a.part, a.days) }));
  if ([...moves, ...added].some((x) => !kids.has(x.person)) || added.some((a) => !a.title || !PARTS.includes(a.part)))
    return { ok: false, reason: "Something in the lineup changed. Start the draft over and try again." };
  const again = form.againIn && form.againIn > 0 && form.againIn <= 366 ? Math.round(form.againIn) : null;
  return save(
    { isDraft: true, starts: form.startsTomorrow ? plus(today, 1) : today, next: again ? plus(today, again) : null, moves, added, gigs: [] },
    by,
  );
}

export async function postGig(form: GigForm, by: Confirm): Promise<SaveResult> {
  const title = String(form.title).trim().slice(0, 80);
  const money = Number(String(form.dollars).replace(/[$,\s]/g, "") || 0);
  const points = Number(String(form.points).trim() || 0);
  if (!title) return { ok: false, reason: "Give the gig a name." };
  if (!Number.isFinite(money) || money < 0 || money > 1000) return { ok: false, reason: "Check the dollar amount." };
  if (!Number.isInteger(points) || points < 0 || points > 500) return { ok: false, reason: "Points can be 0 to 500." };
  const cents = Math.round(money * 100);
  if (!cents && !points) return { ok: false, reason: "Set what it pays: dollars, points or both." };
  if (form.person && !(await store.people()).some((p) => p.id === form.person && p.role !== "parent")) return { ok: false, reason: "Pick who can take it." };
  return save(
    { isDraft: false, starts: todayISO(), next: null, moves: [], added: [], gigs: [{ title, cents, points, person: form.person || null, repeats: form.repeats === true }] },
    by,
  );
}
