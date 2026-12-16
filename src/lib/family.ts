import "server-only";
import { hasSupabase, supabaseServer } from "./supabase";
import type { Bucket, FamilyEvent, Gig, Goal, Money, WeeklyNote } from "./types";

/** Gigs, money, goals, calendar and the weekly note. One implementation per backend. */
export interface FamilyData {
  goals(): Promise<Goal[]>;
  gigs(): Promise<Gig[]>;
  balances(): Promise<Map<string, Money>>;
  events(fromISO: string, toISO: string): Promise<FamilyEvent[]>;
  weeklyNote(weekOf: string): Promise<WeeklyNote | null>;
  completionsSince(dateISO: string): Promise<{ responsibilityId: string; onDate: string }[]>;
  gigStep(gigId: string, personId: string, step: "claim" | "done" | "release"): Promise<void>;
  payGig(gigId: string): Promise<void>;
  addGig(g: { title: string; payCents: number; pillar: Gig["pillar"]; forPerson: string | null; goalId: string | null; dueLabel: string | null }): Promise<void>;
  removeGig(id: string): Promise<void>;
  saveGoal(g: { id?: string; personId: string | null; title: string; detail: string | null; targetCents: number | null; pillar: Goal["pillar"]; targetCount?: number | null; bestCount?: number | null }): Promise<void>;
  addToGoal(id: string, cents: number): Promise<void>;
  addEvent(e: { title: string; detail: string | null; startsAt: string }): Promise<void>;
  removeEvent(id: string): Promise<void>;
  setWeeklyNote(weekOf: string, note: WeeklyNote): Promise<void>;
}

const empty = (): Money => ({ spend: 0, save: 0, tithing: 0 });

// ---------- Demo (server memory) ----------
type Demo = { goals: Goal[]; gigs: Gig[]; ledger: { personId: string; bucket: Bucket; cents: number }[]; events: FamilyEvent[]; notes: Map<string, WeeklyNote>; done: { responsibilityId: string; onDate: string }[] };
const g = globalThis as unknown as { __wosFam?: Demo };
function seedDemo(): Demo {
  const at = (h: number) => new Date(Date.now() + h * 3600 * 1000).toISOString();
  return {
    goals: [
      { id: "g1", personId: null, title: "Family trip", detail: "Our next big trip. Every family gig adds to it.", pillar: "legacy", targetCents: 60000, savedCents: 37200, targetCount: null, bestCount: null, dueOn: null },
      { id: "g2", personId: "rocky", title: "Juggle 50", detail: null, pillar: "vitality", targetCents: null, savedCents: 0, targetCount: 50, bestCount: 31, dueOn: null },
      { id: "g3", personId: "leo", title: "Truck fund", detail: null, pillar: "legacy", targetCents: 200000, savedCents: 31000, targetCount: null, bestCount: null, dueOn: null },
    ],
    gigs: [
      { id: "k1", title: "Clean out the garage", payCents: 3000, pillar: "legacy", forPerson: "leo", goalId: null, dueLabel: "Saturday", status: "open", claimedBy: null },
      { id: "k2", title: "Shovel the driveway", payCents: 1000, pillar: "vitality", forPerson: null, goalId: null, dueLabel: "Next snow", status: "open", claimedBy: null },
      { id: "k3", title: "Wipe down the car inside", payCents: 600, pillar: "character", forPerson: null, goalId: null, dueLabel: "This week", status: "done", claimedBy: "rocky" },
      { id: "k4", title: "Deep clean the kitchen together", payCents: 2000, pillar: "legacy", forPerson: null, goalId: "g1", dueLabel: "Sunday", status: "open", claimedBy: null },
    ],
    ledger: [
      { personId: "rocky", bucket: "spend", cents: 1400 },
      { personId: "rocky", bucket: "save", cents: 2250 },
      { personId: "rocky", bucket: "tithing", cents: 400 },
      { personId: "leo", bucket: "spend", cents: 4200 },
      { personId: "leo", bucket: "save", cents: 31000 },
      { personId: "leo", bucket: "tithing", cents: 1100 },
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
  async goals() { return demo.goals; },
  async gigs() { return demo.gigs; },
  async balances() {
    const m = new Map<string, Money>();
    for (const l of demo.ledger) { const b = m.get(l.personId) ?? empty(); b[l.bucket] += l.cents; m.set(l.personId, b); }
    return m;
  },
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
    if (gig.goalId) { const goal = demo.goals.find((x) => x.id === gig.goalId); if (goal) goal.savedCents += gig.payCents; }
    else {
      const t = Math.round(gig.payCents * 0.1), s = Math.round(gig.payCents * 0.5);
      demo.ledger.push({ personId: gig.claimedBy, bucket: "tithing", cents: t }, { personId: gig.claimedBy, bucket: "save", cents: s }, { personId: gig.claimedBy, bucket: "spend", cents: gig.payCents - t - s });
    }
    gig.status = "paid";
  },
  async addGig(x) { demo.gigs.push({ ...x, id: `k${Date.now()}`, status: "open", claimedBy: null }); },
  async removeGig(id) { demo.gigs = demo.gigs.filter((x) => x.id !== id); },
  async saveGoal(x) {
    const cur = x.id ? demo.goals.find((y) => y.id === x.id) : null;
    if (cur) Object.assign(cur, x);
    else demo.goals.push({ id: `g${Date.now()}`, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, ...x, pillar: x.pillar ?? null } as Goal);
  },
  async addToGoal(id, cents) { const goal = demo.goals.find((x) => x.id === id); if (goal) goal.savedCents += cents; },
  async addEvent(e) { demo.events.push({ ...e, id: `e${Date.now()}` }); },
  async removeEvent(id) { demo.events = demo.events.filter((x) => x.id !== id); },
  async setWeeklyNote(w, n) { demo.notes.set(w, n); },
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
    }));
  },
  async gigs() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_gigs").select("*").neq("status", "paid").order("created_at")) ?? [];
    return rows.map((r) => ({
      id: r.id, title: r.title, payCents: r.pay_cents, pillar: r.pillar, forPerson: r.for_person, goalId: r.goal_id,
      dueLabel: r.due_label, status: r.status, claimedBy: r.claimed_by,
    }));
  },
  async balances() {
    const sb = await supabaseServer();
    const rows = (check(await sb.rpc("wos_balances")) ?? []) as { person_id: string; bucket: Bucket; cents: number }[];
    const m = new Map<string, Money>();
    for (const r of rows) { const b = m.get(r.person_id) ?? empty(); b[r.bucket] = Number(r.cents); m.set(r.person_id, b); }
    return m;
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
      family_id: await fam(sb), title: x.title, pay_cents: x.payCents, pillar: x.pillar, for_person: x.forPerson, goal_id: x.goalId, due_label: x.dueLabel,
    }));
  },
  async removeGig(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gigs").delete().eq("id", id));
  },
  async saveGoal(x) {
    const sb = await supabaseServer();
    const row = { person_id: x.personId, title: x.title, detail: x.detail, target_cents: x.targetCents, pillar: x.pillar, target_count: x.targetCount ?? null, best_count: x.bestCount ?? null };
    if (x.id) check(await sb.from("wos_goals").update(row).eq("id", x.id));
    else check(await sb.from("wos_goals").insert({ ...row, family_id: await fam(sb) }));
  },
  async addToGoal(id, cents) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_goals").select("saved_cents").eq("id", id).single();
    check(await sb.from("wos_goals").update({ saved_cents: Math.max(0, (data?.saved_cents ?? 0) + cents) }).eq("id", id));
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
};

export const family: FamilyData = hasSupabase ? supaData : demoData;
