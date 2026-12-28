import "server-only";
import { cache } from "react";
import { todayISO } from "./dates";
import { cleanDays } from "./jobs";
import { DEMO_PIN } from "./seed";
import { hasSupabase, supabaseServer } from "./supabase";
import type { Part } from "./types";

/** Draft day: when the last one was, and when to nudge for the next. */
export type DraftInfo = { lastOn: string | null; nextOn: string | null };

export type DraftSave = {
  /** Who's confirming, and their PIN, when this device isn't signed in as a parent. */
  parentId: string | null;
  pin: string | null;
  isDraft: boolean;
  starts: string;
  next: string | null;
  moves: { id: string; person: string }[];
  added: { title: string; person: string; part: Part; days: number[] | null }[];
  gigs: { title: string; cents: number; points: number; person: string | null; repeats: boolean }[];
};

const g = globalThis as unknown as { __wosDraft?: DraftInfo };

export const draftInfo = cache(async (): Promise<DraftInfo> => {
  if (!hasSupabase) return g.__wosDraft ?? { lastOn: null, nextOn: null };
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_families").select("last_draft_on, next_draft_on").limit(1).maybeSingle();
    return { lastOn: data?.last_draft_on ?? null, nextOn: data?.next_draft_on ?? null };
  } catch {
    // Never hold up the board over a reminder. "Not due" is the quiet answer.
    return { lastOn: todayISO(), nextOn: null };
  }
});

/** Show the nudge: never drafted yet, or the day they picked has come. */
export function draftDue(i: DraftInfo, today = todayISO()): boolean {
  return i.nextOn ? i.nextOn <= today : !i.lastOn;
}

/** Everything at once or nothing at all. Returns false when the PIN is wrong. */
export async function saveDraft(d: DraftSave, signedInParent: boolean): Promise<boolean> {
  const added = d.added.map((a) => ({ ...a, days: cleanDays(a.part, a.days) }));
  if (hasSupabase) {
    const sb = await supabaseServer();
    const { error } = await sb.rpc("wos_save_draft", {
      p_parent: d.parentId, p_pin: d.pin, p_is_draft: d.isDraft, p_starts: d.starts, p_next: d.next,
      p_moves: d.moves, p_new: added, p_gigs: d.gigs,
    });
    if (error?.message === "wrong pin") return false;
    if (error) throw error;
    return true;
  }

  // Demo: same rules, in memory.
  const { store } = await import("./store");
  const { family } = await import("./family");
  const { prizes } = await import("./prizes");
  if (!signedInParent && !((await store.people()).some((p) => p.id === d.parentId && p.role === "parent") && d.pin === DEMO_PIN)) return false;
  for (const m of d.moves) {
    if ((await store.removedResponsibilities()).some((x) => x.id === m.id && x.house)) await store.restoreResponsibility(m.id);
    const r = (await store.responsibilities()).find((x) => x.id === m.id && x.house);
    if (r) Object.assign(r, { personId: m.person, since: d.starts });
  }
  for (const a of added) {
    await store.addResponsibility({ personId: a.person, title: a.title, pillar: "legacy", part: a.part, days: a.days, house: true, fitness: false });
    const made = (await store.responsibilities()).at(-1);
    if (made) made.since = d.starts;
  }
  for (const x of d.gigs) {
    await family.addGig({ title: x.title, payCents: x.cents, pillar: "legacy", forPerson: x.person, goalId: null, dueLabel: null });
    const made = (await family.gigs()).at(-1);
    if (made) {
      made.repeats = x.repeats;
      if (x.points) await prizes.setGigPoints(made.id, x.points);
    }
  }
  if (d.isDraft) g.__wosDraft = { lastOn: todayISO(), nextOn: d.next };
  return true;
}
