import "server-only";
import { todayISO, weekStartISO } from "./dates";
import { DEMO_PIN, SEED_PEOPLE, SEED_RESPONSIBILITIES } from "./seed";
import { cache } from "react";
import { authUserId, hasSupabase, supabaseServer } from "./supabase";
import { cleanDays, DEFAULT_JOB_POINTS, isOnceAWeek } from "./jobs";
import type { Mood, Part, Person, Pillar, RemovedJob, Responsibility } from "./types";

/** Everything the screens need. One implementation per backend. */
export interface Store {
  people(): Promise<Person[]>;
  /** The person linked to the signed-in account (phones), or null (kitchen / demo). */
  me(): Promise<Person | null>;
  responsibilities(): Promise<Responsibility[]>;
  /** responsibility ids done for today (daily) or this week (weekly) */
  doneIds(): Promise<Set<string>>;
  moods(date: string): Promise<Map<string, Mood>>;
  verifyPin(personId: string, pin: string): Promise<boolean>;
  setDone(r: Responsibility, done: boolean, doneBy: string): Promise<void>;
  setMood(personId: string, mood: Mood): Promise<void>;
  addResponsibility(input: JobInput): Promise<void>;
  editResponsibility(id: string, patch: Partial<JobInput>): Promise<void>;
  /** Takes it off the list. It stays under removed jobs and can come back. */
  removeResponsibility(id: string): Promise<void>;
  removedResponsibilities(): Promise<RemovedJob[]>;
  restoreResponsibility(id: string): Promise<void>;
}

export type JobInput = { personId: string; title: string; pillar: Pillar; part: Part; days: number[] | null; house: boolean; fitness: boolean; points?: number };

/** The job after an edit. A new kid or new days start counting today, so past days (and streaks) don't change. */
function edited(r: Responsibility, patch: Partial<JobInput>): Responsibility {
  const next = { ...r, ...patch };
  next.days = cleanDays(next.part, next.days);
  const moved = next.personId !== r.personId || isOnceAWeek(next) !== isOnceAWeek(r) || String(next.days) !== String(r.days);
  return { ...next, since: moved ? todayISO() : r.since };
}

function completionDate(r: Responsibility) {
  return isOnceAWeek(r) ? weekStartISO() : todayISO();
}

// ---------- Demo store (no database yet): lives in server memory. ----------
type Demo = { resp: Responsibility[]; removed: RemovedJob[]; done: Map<string, string>; moods: Map<string, Mood> };
const g = globalThis as unknown as { __wosDemo?: Demo };
const demo: Demo = (g.__wosDemo ??= { resp: [...SEED_RESPONSIBILITIES], removed: [], done: new Map(), moods: new Map() });

const demoStore: Store = {
  async people() {
    return SEED_PEOPLE;
  },
  async me() {
    // Demo only (no database): a `wos-demo-as` cookie stands in for a signed-in phone, for previews and screenshots.
    const { cookies } = await import("next/headers");
    const as = (await cookies()).get("wos-demo-as")?.value;
    return SEED_PEOPLE.find((p) => p.slug === as) ?? null;
  },
  async responsibilities() {
    return demo.resp;
  },
  async doneIds() {
    const ids = new Set<string>();
    for (const r of demo.resp) if (demo.done.get(r.id) === completionDate(r)) ids.add(r.id);
    return ids;
  },
  async moods(date) {
    const out = new Map<string, Mood>();
    for (const [k, v] of demo.moods) {
      const [pid, d] = k.split("|");
      if (d === date) out.set(pid, v);
    }
    return out;
  },
  async verifyPin(personId, pin) {
    const p = SEED_PEOPLE.find((x) => x.id === personId);
    return Boolean(p && (!p.hasPin || pin === DEMO_PIN));
  },
  async setDone(r, done) {
    if (done) demo.done.set(r.id, completionDate(r));
    else demo.done.delete(r.id);
  },
  async setMood(personId, mood) {
    demo.moods.set(`${personId}|${todayISO()}`, mood);
  },
  async addResponsibility(input) {
    demo.resp.push({ ...input, points: input.points ?? DEFAULT_JOB_POINTS, days: cleanDays(input.part, input.days), since: todayISO(), id: `r${Date.now()}`, sortOrder: demo.resp.length });
  },
  async removeResponsibility(id) {
    const r = demo.resp.find((x) => x.id === id);
    if (!r) throw new Error("No job with that id.");
    demo.resp = demo.resp.filter((x) => x.id !== id);
    demo.removed.unshift({ ...r, removedAt: new Date().toISOString() });
  },
  async editResponsibility(id, patch) {
    if (!demo.resp.some((r) => r.id === id)) throw new Error("No job with that id.");
    demo.resp = demo.resp.map((r) => (r.id === id ? edited(r, patch) : r));
  },
  async removedResponsibilities() {
    return demo.removed;
  },
  async restoreResponsibility(id) {
    const r = demo.removed.find((x) => x.id === id);
    if (!r) throw new Error("No removed job with that id.");
    demo.removed = demo.removed.filter((x) => x.id !== id);
    demo.resp.push({ ...r, since: todayISO() });
  },
};

// ---------- Supabase store: RLS scopes every query to the signed-in family. ----------
// The family list is read by nearly every screen, and again by me(), viewer(), currentParent()
// and canActFor(). React cache runs it once per request; both queries go out together.
const supaFamily = cache(async () => {
  const sb = await supabaseServer();
  const [{ data, error }, { data: pins }] = await Promise.all([
    sb
      .from("wos_people")
      .select("id, slug, display_name, initials, role, sort_order, auth_user_id")
      .eq("active", true)
      .neq("role", "kitchen")
      .order("sort_order"),
    sb.rpc("wos_people_with_pin"),
  ]);
  if (error) throw error;
  const withPin = new Set<string>((pins ?? []).map((p: { id: string }) => p.id));
  const byAuthUser = new Map<string, string>();
  const people: Person[] = (data ?? []).map((p) => {
    if (p.auth_user_id) byAuthUser.set(p.auth_user_id, p.id);
    return {
      id: p.id,
      slug: p.slug,
      displayName: p.display_name,
      initials: p.initials,
      role: p.role,
      hasPin: withPin.has(p.id),
    };
  });
  return { people, byAuthUser };
});

// The kitchen account isn't in the people list, so it resolves to null, as before.
const supaMe = cache(async (): Promise<Person | null> => {
  const uid = await authUserId();
  if (!uid) return null;
  const { people, byAuthUser } = await supaFamily();
  const id = byAuthUser.get(uid);
  return people.find((p) => p.id === id) ?? null;
});

const JOB_COLS = "id, person_id, title, pillar, part, days, since, sort_order, house, fitness, points";
const JOB_COLS_LEGACY = "id, person_id, title, pillar, part, days, since, sort_order, house, fitness";
type JobRow = { id: string; person_id: string; title: string; pillar: Pillar; part: Part; days: number[] | null; since: string | null; sort_order: number; house: boolean; fitness: boolean; points?: number | null };
const toJob = (r: JobRow): Responsibility => ({
  id: r.id, personId: r.person_id, title: r.title, pillar: r.pillar, part: r.part, days: r.days, since: r.since, sortOrder: r.sort_order, house: r.house, fitness: r.fitness, points: r.points ?? DEFAULT_JOB_POINTS,
});
/** True when the points column isn't in the database yet (code deployed before the migration). */
function missingPoints(e: unknown) {
  const code = (e as { code?: string })?.code ?? "";
  return code === "42703" || code === "PGRST204";
}
/** Row security hides a refused write as "no rows", so check that one really changed. */
function changed(res: { data: unknown[] | null; error: unknown }) {
  if (res.error) throw res.error;
  if (!res.data?.length) throw new Error("That job couldn't be changed.");
}

const supaStore: Store = {
  people: async () => (await supaFamily()).people,
  me: () => supaMe(),
  async responsibilities() {
    const sb = await supabaseServer();
    const first = await sb.from("wos_responsibilities").select(JOB_COLS).eq("active", true).order("sort_order");
    if (!first.error) return ((first.data ?? []) as JobRow[]).map(toJob);
    if (!missingPoints(first.error)) throw first.error;
    const { data, error } = await sb.from("wos_responsibilities").select(JOB_COLS_LEGACY).eq("active", true).order("sort_order");
    if (error) throw error;
    return ((data ?? []) as JobRow[]).map(toJob);
  },
  async doneIds() {
    const sb = await supabaseServer();
    const { data, error } = await sb
      .from("wos_completions")
      .select("responsibility_id, on_date, job:wos_responsibilities!inner(part, days)")
      .in("on_date", [todayISO(), weekStartISO()]);
    if (error) throw error;
    // Monday's ticks come back all week, so only a once-a-week job may count one from Monday.
    const rows = (data ?? []) as unknown as { responsibility_id: string; on_date: string; job: Pick<Responsibility, "part" | "days"> }[];
    return new Set(rows.filter((c) => c.on_date === (isOnceAWeek(c.job) ? weekStartISO() : todayISO())).map((c) => c.responsibility_id));
  },
  async moods(date) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_moods").select("person_id, level").eq("on_date", date);
    return new Map((data ?? []).map((m) => [m.person_id as string, m.level as Mood]));
  },
  async verifyPin(personId, pin) {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("wos_verify_pin", { p_person: personId, p_pin: pin });
    return data === true;
  },
  async setDone(r, done, doneBy) {
    const sb = await supabaseServer();
    const onDate = completionDate(r);
    if (done) {
      const { data: fam } = await sb.rpc("wos_my_family_id");
      const { error } = await sb.from("wos_completions").upsert(
        { family_id: fam, responsibility_id: r.id, person_id: r.personId, on_date: onDate, done_by: doneBy },
        { onConflict: "responsibility_id,on_date", ignoreDuplicates: true },
      );
      if (error) throw error;
    } else {
      const { error } = await sb.from("wos_completions").delete().eq("responsibility_id", r.id).eq("on_date", onDate);
      if (error) throw error;
    }
  },
  async setMood(personId, mood) {
    const sb = await supabaseServer();
    const { error } = await sb.rpc("wos_log_mood", { p_person: personId, p_level: mood });
    if (error) throw error;
  },
  async addResponsibility(input) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    const row = {
      family_id: fam,
      person_id: input.personId,
      title: input.title,
      pillar: input.pillar,
      part: input.part,
      days: cleanDays(input.part, input.days),
      since: todayISO(),
      sort_order: 100,
      house: input.house,
      fitness: input.fitness,
      points: input.points ?? DEFAULT_JOB_POINTS,
    };
    const { error } = await sb.from("wos_responsibilities").insert(row);
    if (!error) return;
    if (!missingPoints(error) || row.points !== DEFAULT_JOB_POINTS) throw error;
    const { points, ...legacy } = row;
    void points;
    const retry = await sb.from("wos_responsibilities").insert(legacy);
    if (retry.error) throw retry.error;
  },
  async removeResponsibility(id) {
    const sb = await supabaseServer();
    changed(await sb.from("wos_responsibilities").update({ active: false, removed_at: new Date().toISOString() }).eq("id", id).select("id"));
  },
  async editResponsibility(id, patch) {
    const sb = await supabaseServer();
    let loaded = await sb.from("wos_responsibilities").select(JOB_COLS).eq("id", id).eq("active", true).maybeSingle();
    if (loaded.error && missingPoints(loaded.error)) {
      loaded = await sb.from("wos_responsibilities").select(JOB_COLS_LEGACY).eq("id", id).eq("active", true).maybeSingle();
    }
    if (loaded.error) throw loaded.error;
    if (!loaded.data) throw new Error("No job with that id.");
    const r = edited(toJob(loaded.data as JobRow), patch);
    const row = { person_id: r.personId, title: r.title, pillar: r.pillar, part: r.part, days: r.days, since: r.since, house: r.house, fitness: r.fitness, points: r.points };
    const saved = await sb.from("wos_responsibilities").update(row).eq("id", id).select("id");
    if (!saved.error) {
      changed(saved);
      return;
    }
    if (!missingPoints(saved.error) || r.points !== DEFAULT_JOB_POINTS) throw saved.error;
    const { points, ...legacy } = row;
    void points;
    changed(await sb.from("wos_responsibilities").update(legacy).eq("id", id).select("id"));
  },
  async removedResponsibilities() {
    const sb = await supabaseServer();
    const first = await sb
      .from("wos_responsibilities")
      .select(`${JOB_COLS}, removed_at`)
      .eq("active", false)
      .order("removed_at", { ascending: false, nullsFirst: false });
    const rows = !first.error
      ? first
      : missingPoints(first.error)
        ? await sb.from("wos_responsibilities").select(`${JOB_COLS_LEGACY}, removed_at`).eq("active", false).order("removed_at", { ascending: false, nullsFirst: false })
        : first;
    if (rows.error) throw rows.error;
    return ((rows.data ?? []) as (JobRow & { removed_at: string | null })[]).map((r) => ({ ...toJob(r), removedAt: r.removed_at }));
  },
  async restoreResponsibility(id) {
    const sb = await supabaseServer();
    changed(await sb.from("wos_responsibilities").update({ active: true, removed_at: null, since: todayISO() }).eq("id", id).select("id"));
  },
};

export const store: Store = hasSupabase ? supaStore : demoStore;
export const isDemo = !hasSupabase;
