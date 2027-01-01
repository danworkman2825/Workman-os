import "server-only";
import { todayISO } from "./dates";
import { hasSupabase, supabaseServer } from "./supabase";
import type { Earned, FamilyEvent, Gig, Goal, WeeklyNote } from "./types";

/** Gigs, money, goals, calendar and the weekly note. One implementation per backend. */
export interface FamilyData {
  goals(): Promise<Goal[]>;
  gigs(): Promise<Gig[]>;
  /** Every paid gig that had a $ on it, newest first. */
  earned(): Promise<Earned[]>;
  events(fromISO: string, toISO: string): Promise<FamilyEvent[]>;
  weeklyNote(weekOf: string): Promise<WeeklyNote | null>;
  completionsSince(dateISO: string): Promise<{ responsibilityId: string; onDate: string }[]>;
  gigStep(gigId: string, personId: string, step: "claim" | "done" | "release"): Promise<void>;
  payGig(gigId: string): Promise<void>;
  addGig(g: { title: string; payCents: number; pillar: Gig["pillar"]; forPerson: string | null; goalId: string | null; dueLabel: string | null; repeats?: boolean }): Promise<void>;
  removeGig(id: string): Promise<void>;
  saveGoal(g: { id?: string; personId: string | null; title: string; detail: string | null; targetCents: number | null; pillar: Goal["pillar"]; targetCount?: number | null; bestCount?: number | null; targetPoints?: number | null; bonusPoints?: number; reward?: string | null }): Promise<void>;
  /** Points toward each active points goal, by goal id. */
  goalPoints(): Promise<Map<string, number>>;
  /** Parent marks a goal as reached (reward given). It leaves the screens. */
  closeGoal(id: string): Promise<void>;
  /** Parent adds points to a goal by hand (negative takes some back). */
  addToGoal(id: string, points: number): Promise<void>;
  addEvent(e: { title: string; detail: string | null; startsAt: string }): Promise<void>;
  removeEvent(id: string): Promise<void>;
  setWeeklyNote(weekOf: string, note: WeeklyNote): Promise<void>;
}

// ---------- Demo (server memory) ----------
type Demo = { goals: Goal[]; gigs: Gig[]; earned: Earned[]; events: FamilyEvent[]; notes: Map<string, WeeklyNote>; done: { responsibilityId: string; onDate: string }[] };
const g = globalThis as unknown as { __wosFam?: Demo };
function seedDemo(): Demo {
  const at = (h: number) => new Date(Date.now() + h * 3600 * 1000).toISOString();
  return {
    goals: [
      { id: "g1", personId: null, title: "Family trip", detail: "Our next big trip. Every job adds its points.", pillar: "legacy", targetCents: null, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, targetPoints: 500, bonusPoints: 375, reward: null, startedOn: null, reachedAt: null },
      { id: "g2", personId: "rocky", title: "Pick Friday's dinner and movie", detail: null, pillar: null, targetCents: null, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, targetPoints: 50, bonusPoints: 0, reward: "Pick Friday's dinner and movie", startedOn: null, reachedAt: null },
      { id: "g3", personId: "leo", title: "Day off from dishes", detail: null, pillar: null, targetCents: null, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, targetPoints: 60, bonusPoints: 0, reward: "A Saturday with no dishes", startedOn: null, reachedAt: null },
    ],
    gigs: [
      { id: "k1", title: "Clean out the garage", payCents: 3000, pillar: "legacy", forPerson: "leo", goalId: null, dueLabel: "Saturday", status: "open", claimedBy: null },
      { id: "k2", title: "Shovel the driveway", payCents: 1000, pillar: "vitality", forPerson: null, goalId: null, dueLabel: "Next snow", status: "open", claimedBy: null },
      { id: "k3", title: "Wipe down the car inside", payCents: 600, pillar: "character", forPerson: null, goalId: null, dueLabel: "This week", status: "done", claimedBy: "rocky" },
      { id: "k4", title: "Deep clean the kitchen together", payCents: 0, pillar: "legacy", forPerson: null, goalId: null, dueLabel: "Sunday", status: "open", claimedBy: null },
    ],
    earned: [
      { personId: "leo", cents: 3000, title: "Clean out the garage", at: at(-30) },
      { personId: "rocky", cents: 4000, title: "Rake the leaves", at: at(-50) },
      { personId: "rocky", cents: 600, title: "Wipe down the car inside", at: at(-190) },
    ],
    events: [
      { id: "e1", title: "Rocky to soccer", detail: "Dad drives", startsAt: at(0.5) },
      { id: "e2", title: "Family dinner", detail: "Everyone home", startsAt: at(1.5) },
      { id: "e3", title: "Goldie tumbling", detail: "Mom drives", startsAt: at(2) },
      { id: "e4", title: "Scripture and prayer", detail: "Goldie picks the song", startsAt: at(18) },
    ],
    notes: new Map(),
    done: [],
  };
}
const demo = (g.__wosFam ??= seedDemo());

const demoData: FamilyData = {
  async goals() { return demo.goals.filter((x) => !x.reachedAt); },
  async gigs() { return demo.gigs; },
  async earned() { return demo.earned; },
  async events(from, to) { return demo.events.filter((e) => e.startsAt >= from && e.startsAt < to).sort((a, b) => a.startsAt.localeCompare(b.startsAt)); },
  async weeklyNote(w) { return demo.notes.get(w) ?? null; },
  async completionsSince() { return demo.done; },
  async gigStep(id, personId, step) {
    const gig = demo.gigs.find((x) => x.id === id);
    if (!gig) return;
    if (step === "claim" && gig.status === "open") Object.assign(gig, { status: "claimed", claimedBy: personId });
    if (step === "done" && gig.claimedBy === personId) gig.status = "done";
    if (step === "release" && gig.claimedBy === personId) Object.assign(gig, { status: "open", claimedBy: null });
  },
  async payGig(id) {
    const gig = demo.gigs.find((x) => x.id === id);
    if (!gig || gig.status !== "done" || !gig.claimedBy) return;
    if (gig.payCents > 0) demo.earned.unshift({ personId: gig.claimedBy, cents: gig.payCents, title: gig.title, at: new Date().toISOString() });
    gig.status = "paid";
    if (gig.repeats) demo.gigs.push({ ...gig, id: `k${Date.now()}`, status: "open", claimedBy: null });
  },
  async addGig(x) { demo.gigs.push({ ...x, id: `k${Date.now()}`, status: "open", claimedBy: null }); },
  async removeGig(id) { demo.gigs = demo.gigs.filter((x) => x.id !== id); },
  async saveGoal(x) {
    const cur = x.id ? demo.goals.find((y) => y.id === x.id) : null;
    if (cur) Object.assign(cur, x);
    else demo.goals.push({ id: `g${Date.now()}`, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, bonusPoints: 0, ...x, pillar: x.pillar ?? null } as Goal);
  },
  async addToGoal(id, points) { const goal = demo.goals.find((x) => x.id === id); if (goal) goal.bonusPoints += points; },
  async addEvent(e) { demo.events.push({ ...e, id: `e${Date.now()}` }); },
  async removeEvent(id) { demo.events = demo.events.filter((x) => x.id !== id); },
  async setWeeklyNote(w, n) { demo.notes.set(w, n); },
  async goalPoints() {
    // Demo has no completion history: a believable head start per goal.
    return new Map(demo.goals.filter((x) => x.targetPoints).map((x, i) => [x.id, x.bonusPoints + (x.personId ? i * 21 - 3 : 38)]));
  },
  async closeGoal(id) { const goal = demo.goals.find((x) => x.id === id); if (goal) goal.reachedAt = new Date().toISOString(); },
};

// ---------- Supabase ----------
async function fam(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  const { data } = await sb.rpc("wos_my_family_id");
  return data as string;
}
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}

const supaData: FamilyData = {
  async goals() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_goals").select("*").eq("active", true).order("created_at")) ?? [];
    return rows.map((r) => ({
      id: r.id, personId: r.person_id, title: r.title, detail: r.detail, pillar: r.pillar,
      targetCents: r.target_cents, savedCents: r.saved_cents, targetCount: r.target_count, bestCount: r.best_count, dueOn: r.due_on,
      targetPoints: r.target_points ?? null, bonusPoints: r.bonus_points ?? 0, reward: r.reward ?? null, startedOn: r.started_on ?? null, reachedAt: r.reached_at ?? null,
    }));
  },
  async gigs() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_gigs").select("*").neq("status", "paid").order("created_at")) ?? [];
    return rows.map((r) => ({
      id: r.id, title: r.title, payCents: r.pay_cents, pillar: r.pillar, forPerson: r.for_person, goalId: r.goal_id,
      dueLabel: r.due_label, status: r.status, claimedBy: r.claimed_by, repeats: r.repeats ?? false,
    }));
  },
  async earned() {
    // Paid gigs are the record, and everyone in the family can read them, so this works on the kitchen iPad too.
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_gigs").select("claimed_by, pay_cents, title, paid_at").eq("status", "paid").gt("pay_cents", 0).is("goal_id", null).not("claimed_by", "is", null).order("paid_at", { ascending: false })) ?? [];
    return rows.map((r) => ({ personId: r.claimed_by, cents: r.pay_cents, title: r.title, at: r.paid_at }));
  },
  async events(from, to) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_events").select("*").gte("starts_at", from).lt("starts_at", to).order("starts_at")) ?? [];
    return rows.map((r) => ({ id: r.id, title: r.title, detail: r.detail, startsAt: r.starts_at }));
  },
  async weeklyNote(w) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_weekly_notes").select("heading, body").eq("week_of", w).maybeSingle();
    return data ? { heading: data.heading, body: data.body } : null;
  },
  async completionsSince(d) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_completions").select("responsibility_id, on_date").gte("on_date", d)) ?? [];
    return rows.map((r) => ({ responsibilityId: r.responsibility_id, onDate: r.on_date }));
  },
  async gigStep(id, personId, step) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_gig_step", { p_gig: id, p_person: personId, p_step: step }));
  },
  async payGig(id) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_pay_gig", { p_gig: id }));
  },
  async addGig(x) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gigs").insert({
      family_id: await fam(sb), title: x.title, pay_cents: x.payCents, pillar: x.pillar, for_person: x.forPerson, goal_id: x.goalId, due_label: x.dueLabel, repeats: x.repeats ?? false,
    }));
  },
  async removeGig(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gigs").delete().eq("id", id));
  },
  async saveGoal(x) {
    const sb = await supabaseServer();
    const row: Record<string, unknown> = { person_id: x.personId, title: x.title, detail: x.detail, target_cents: x.targetCents, pillar: x.pillar, target_count: x.targetCount ?? null, best_count: x.bestCount ?? null };
    if (x.targetPoints !== undefined) row.target_points = x.targetPoints;
    if (x.bonusPoints !== undefined) row.bonus_points = x.bonusPoints;
    if (x.reward !== undefined) row.reward = x.reward;
    if (x.id) check(await sb.from("wos_goals").update(row).eq("id", x.id));
    else check(await sb.from("wos_goals").insert({ ...row, family_id: await fam(sb), started_on: todayISO() }));
  },
  async addToGoal(id, points) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_goals").select("bonus_points").eq("id", id).single();
    check(await sb.from("wos_goals").update({ bonus_points: (data?.bonus_points ?? 0) + points }).eq("id", id));
  },
  async addEvent(e) {
    const sb = await supabaseServer();
    check(await sb.from("wos_events").insert({ family_id: await fam(sb), title: e.title, detail: e.detail, starts_at: e.startsAt }));
  },
  async removeEvent(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_events").delete().eq("id", id));
  },
  async setWeeklyNote(w, n) {
    const sb = await supabaseServer();
    check(await sb.from("wos_weekly_notes").upsert({ family_id: await fam(sb), week_of: w, heading: n.heading, body: n.body }));
  },
  async goalPoints() {
    const sb = await supabaseServer();
    const rows = (check(await sb.rpc("wos_goal_points")) ?? []) as { goal_id: string; points: number }[];
    return new Map(rows.map((r) => [r.goal_id, Number(r.points)]));
  },
  async closeGoal(id: string) {
    const sb = await supabaseServer();
    check(await sb.from("wos_goals").update({ active: false, reached_at: new Date().toISOString() }).eq("id", id));
  },
};


export const family: FamilyData = hasSupabase ? supaData : demoData;
