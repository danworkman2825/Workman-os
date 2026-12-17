import "server-only";
import { todayISO, weekStartISO } from "./dates";
import { DEMO_PIN, SEED_PEOPLE, SEED_RESPONSIBILITIES } from "./seed";
import { cache } from "react";
import { authUserId, hasSupabase, supabaseServer } from "./supabase";
import type { Mood, Part, Person, Pillar, Responsibility } from "./types";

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
  addResponsibility(input: { personId: string; title: string; pillar: Pillar; part: Part; weekday: number | null }): Promise<void>;
  removeResponsibility(id: string): Promise<void>;
}

function completionDate(r: Responsibility) {
  return r.part === "weekly" ? weekStartISO() : todayISO();
}

// ---------- Demo store (no database yet): lives in server memory. ----------
type Demo = { resp: Responsibility[]; done: Map<string, string>; moods: Map<string, Mood> };
const g = globalThis as unknown as { __wosDemo?: Demo };
const demo = (g.__wosDemo ??= { resp: [...SEED_RESPONSIBILITIES], done: new Map(), moods: new Map() });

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
    demo.resp.push({ ...input, id: `r${Date.now()}`, sortOrder: demo.resp.length });
  },
  async removeResponsibility(id) {
    demo.resp = demo.resp.filter((r) => r.id !== id);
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

const supaStore: Store = {
  people: async () => (await supaFamily()).people,
  me: () => supaMe(),
  async responsibilities() {
    const sb = await supabaseServer();
    const { data, error } = await sb
      .from("wos_responsibilities")
      .select("id, person_id, title, pillar, part, weekday, sort_order")
      .eq("active", true)
      .order("sort_order");
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      personId: r.person_id,
      title: r.title,
      pillar: r.pillar,
      part: r.part,
      weekday: r.weekday,
      sortOrder: r.sort_order,
    }));
  },
  async doneIds() {
    const sb = await supabaseServer();
    const { data, error } = await sb
      .from("wos_completions")
      .select("responsibility_id, on_date")
      .in("on_date", [todayISO(), weekStartISO()]);
    if (error) throw error;
    return new Set((data ?? []).map((c) => c.responsibility_id as string));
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
    const { error } = await sb.from("wos_responsibilities").insert({
      family_id: fam,
      person_id: input.personId,
      title: input.title,
      pillar: input.pillar,
      part: input.part,
      weekday: input.weekday,
      sort_order: 100,
    });
    if (error) throw error;
  },
  async removeResponsibility(id) {
    const sb = await supabaseServer();
    const { error } = await sb.from("wos_responsibilities").update({ active: false }).eq("id", id);
    if (error) throw error;
  },
};

export const store: Store = hasSupabase ? supaStore : demoStore;
export const isDemo = !hasSupabase;
