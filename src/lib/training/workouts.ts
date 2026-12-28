import "server-only";
import { cache } from "react";
import { hasSupabase, supabaseServer } from "@/lib/supabase";
import { cleanBlocks, type Video, type Videos } from "./moves";
import type { Block } from "./types";

/** A workout a parent built, or (with a slot) their version of one from the 12-week plan. */
export type Workout = {
  id: string;
  personId: string;
  title: string;
  focus: string;
  minutes: number;
  blocks: Block[];
  /** 0=Sun..6=Sat. Empty means any day. */
  days: number[];
  startOn: string;
  programKey: string | null;
  slot: string | null;
  fromWeek: number | null;
  toWeek: number | null;
  archived: boolean;
  updatedAt: string;
};
export type WorkoutInput = Omit<Workout, "id" | "archived" | "updatedAt">;

export interface WorkoutData {
  all(): Promise<Workout[]>;
  create(w: WorkoutInput, by: string | null): Promise<void>;
  update(id: string, patch: Partial<Pick<Workout, "title" | "focus" | "minutes" | "blocks" | "days" | "toWeek" | "archived">>): Promise<void>;
  videos(): Promise<Videos>;
  setVideo(moveKey: string, v: Video | null): Promise<void>;
}

// ---------- Demo (server memory) ----------
type Demo = { workouts: Workout[]; videos: Videos; n: number };
const g = globalThis as unknown as { __wosWorkouts?: Demo };
const demo = (g.__wosWorkouts ??= { workouts: [], videos: {}, n: 0 });

const demoData: WorkoutData = {
  async all() { return demo.workouts; },
  async create(w) { demo.workouts.push({ ...w, id: `w${++demo.n}`, archived: false, updatedAt: new Date().toISOString() }); },
  async update(id, patch) {
    const w = demo.workouts.find((x) => x.id === id);
    if (w) Object.assign(w, patch, { updatedAt: new Date().toISOString() });
  },
  async videos() { return { ...demo.videos }; },
  async setVideo(key, v) {
    if (v) demo.videos[key] = v;
    else delete demo.videos[key];
  },
};

// ---------- Supabase ----------
/** The app can go live a moment before the tables do; until then there are simply no custom workouts. */
const notThereYet = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";
const orThrow = (e: unknown) => { if (e) throw e; };

const supaData: WorkoutData = {
  all: cache(async () => {
    const sb = await supabaseServer();
    const { data, error } = await sb.from("wos_workouts").select("*").order("created_at");
    if (notThereYet(error)) return [];
    orThrow(error);
    return (data ?? []).map((r) => ({
      id: r.id, personId: r.person_id, title: r.title, focus: r.focus, minutes: r.minutes, blocks: cleanBlocks(r.blocks), days: r.days ?? [],
      startOn: r.start_on, programKey: r.program_key, slot: r.slot, fromWeek: r.from_week, toWeek: r.to_week, archived: Boolean(r.archived_at), updatedAt: r.updated_at,
    }));
  }),
  async create(w, by) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    const { error } = await sb.from("wos_workouts").insert({
      family_id: fam, person_id: w.personId, title: w.title, focus: w.focus, minutes: w.minutes, blocks: w.blocks, days: w.days, start_on: w.startOn,
      program_key: w.programKey, slot: w.slot, from_week: w.fromWeek, to_week: w.toWeek, created_by: by,
    });
    orThrow(error);
  },
  async update(id, p) {
    const sb = await supabaseServer();
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    for (const k of ["title", "focus", "minutes", "blocks", "days"] as const) if (p[k] !== undefined) row[k] = p[k];
    if (p.toWeek !== undefined) row.to_week = p.toWeek;
    if (p.archived !== undefined) row.archived_at = p.archived ? new Date().toISOString() : null;
    const { error } = await sb.from("wos_workouts").update(row).eq("id", id);
    orThrow(error);
  },
  videos: cache(async () => {
    const sb = await supabaseServer();
    const { data, error } = await sb.from("wos_move_videos").select("*").is("removed_at", null);
    if (notThereYet(error)) return {};
    orThrow(error);
    return Object.fromEntries((data ?? []).map((r) => [r.move_key, { id: r.youtube_id, title: r.title, start: r.start_s, end: r.end_s }]));
  }),
  async setVideo(key, v) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    const now = new Date().toISOString();
    const { error } = v
      ? await sb.from("wos_move_videos").upsert(
          { family_id: fam, move_key: key, youtube_id: v.id, title: v.title, start_s: v.start, end_s: v.end, removed_at: null, updated_at: now },
          { onConflict: "family_id,move_key" },
        )
      : await sb.from("wos_move_videos").update({ removed_at: now, updated_at: now }).eq("family_id", fam).eq("move_key", key);
    orThrow(error);
  },
};

export const workouts: WorkoutData = hasSupabase ? supaData : demoData;
