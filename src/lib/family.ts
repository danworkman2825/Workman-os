import "server-only";
import { todayISO } from "./dates";
import { SEED_PEOPLE } from "./seed";
import { hasSupabase, supabaseServer } from "./supabase";
import { defaultSplit, type Bucket, type FamilyEvent, type Gig, type Goal, type Money, type Person, type Split, type WeeklyNote } from "./types";

export type LedgerLine = { personId: string; bucket: Bucket; cents: number; note: string; at: string };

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
  saveGoal(g: { id?: string; personId: string | null; title: string; detail: string | null; targetCents: number | null; pillar: Goal["pillar"]; targetCount?: number | null; bestCount?: number | null; targetPoints?: number | null; bonusPoints?: number; reward?: string | null }): Promise<void>;
  /** Points toward each active points goal, by goal id. */
  goalPoints(): Promise<Map<string, number>>;
  /** Parent marks a goal as reached (reward given). It leaves the screens. */
  closeGoal(id: string): Promise<void>;
  /** Paycheck from a real job, split into the jars (with the parents' match). */
  logPaycheck(personId: string, cents: number, note: string): Promise<void>;
  /** Parent takes money out of a jar, like a soccer fee from My Stuff. */
  takeOut(personId: string, bucket: Bucket, cents: number, note: string): Promise<void>;
  splits(people: Person[]): Promise<Map<string, Split>>;
  setSplit(personId: string, split: Split): Promise<void>;
  /** Latest money moves, newest first. */
  ledger(limit: number): Promise<LedgerLine[]>;
  /** Parent adds points to a goal by hand (negative takes some back). */
  addToGoal(id: string, points: number): Promise<void>;
  addEvent(e: { title: string; detail: string | null; startsAt: string }): Promise<void>;
  removeEvent(id: string): Promise<void>;
  setWeeklyNote(weekOf: string, note: WeeklyNote): Promise<void>;
}

const empty = (): Money => ({ tithing: 0, fun: 0, save: 0, stuff: 0 });

/** Same math as wos_into_jars in the database. */
export function splitCents(cents: number, s: Split) {
  const tithing = Math.round((cents * s.tithing) / 100);
  const fun = Math.round((cents * s.fun) / 100);
  const save = Math.round((cents * s.save) / 100);
  const stuff = cents - tithing - fun - save;
  return { tithing, fun, save, stuff, match: Math.round((stuff * s.match) / 100) };
}

// ---------- Demo (server memory) ----------
type Demo = { goals: Goal[]; gigs: Gig[]; ledger: LedgerLine[]; split: Map<string, Split>; events: FamilyEvent[]; notes: Map<string, WeeklyNote>; done: { responsibilityId: string; onDate: string }[] };
const g = globalThis as unknown as { __wosFam?: Demo };
function seedDemo(): Demo {
  const at = (h: number) => new Date(Date.now() + h * 3600 * 1000).toISOString();
  return {
    goals: [
      { id: "g1", personId: null, title: "Family trip", detail: "Our next big trip. Every job adds a point.", pillar: "legacy", targetCents: null, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, targetPoints: 500, bonusPoints: 375, reward: null, startedOn: null, reachedAt: null },
      { id: "g2", personId: "rocky", title: "Pick Friday's dinner and movie", detail: null, pillar: null, targetCents: null, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, targetPoints: 50, bonusPoints: 0, reward: "Pick Friday's dinner and movie", startedOn: null, reachedAt: null },
      { id: "g3", personId: "leo", title: "Day off from dishes", detail: null, pillar: null, targetCents: null, savedCents: 0, targetCount: null, bestCount: null, dueOn: null, targetPoints: 60, bonusPoints: 0, reward: "A Saturday with no dishes", startedOn: null, reachedAt: null },
    ],
    gigs: [
      { id: "k1", title: "Clean out the garage", payCents: 3000, pillar: "legacy", forPerson: "leo", goalId: null, dueLabel: "Saturday", status: "open", claimedBy: null },
      { id: "k2", title: "Shovel the driveway", payCents: 1000, pillar: "vitality", forPerson: null, goalId: null, dueLabel: "Next snow", status: "open", claimedBy: null },
      { id: "k3", title: "Wipe down the car inside", payCents: 600, pillar: "character", forPerson: null, goalId: null, dueLabel: "This week", status: "done", claimedBy: "rocky" },
      { id: "k4", title: "Deep clean the kitchen together", payCents: 0, pillar: "legacy", forPerson: null, goalId: null, dueLabel: "Sunday", status: "open", claimedBy: null },
    ],
    ledger: [
      { personId: "rocky", bucket: "tithing", cents: 400, note: "Rake the leaves", at: at(-50) },
      { personId: "rocky", bucket: "fun", cents: 1200, note: "Rake the leaves", at: at(-50) },
      { personId: "rocky", bucket: "save", cents: 1200, note: "Rake the leaves", at: at(-50) },
      { personId: "rocky", bucket: "stuff", cents: 1200, note: "Rake the leaves", at: at(-50) },
      { personId: "rocky", bucket: "stuff", cents: 1200, note: "Parent match: Rake the leaves", at: at(-50) },
      { personId: "leo", bucket: "tithing", cents: 2400, note: "Paycheck", at: at(-30) },
      { personId: "leo", bucket: "fun", cents: 4800, note: "Paycheck", at: at(-30) },
      { personId: "leo", bucket: "save", cents: 7200, note: "Paycheck", at: at(-30) },
      { personId: "leo", bucket: "stuff", cents: 9600, note: "Paycheck", at: at(-30) },
      { personId: "leo", bucket: "stuff", cents: 4800, note: "Parent match: Paycheck", at: at(-30) },
    ],
    split: new Map(),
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
    if (gig.payCents > 0) demoJars(gig.claimedBy, gig.payCents, gig.title);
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
  async logPaycheck(personId, cents, note) { demoJars(personId, cents, note || "Paycheck"); },
  async takeOut(personId, bucket, cents, note) { demo.ledger.push({ personId, bucket, cents: -cents, note, at: new Date().toISOString() }); },
  async splits(people) { return new Map(people.map((p) => [p.id, demo.split.get(p.id) ?? defaultSplit(p.role)])); },
  async setSplit(personId, split) { demo.split.set(personId, split); },
  async ledger(limit) { return [...demo.ledger].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit); },
};

function demoJars(personId: string, cents: number, note: string) {
  const role = SEED_PEOPLE.find((p) => p.id === personId)?.role ?? "kid";
  const s = splitCents(cents, demo.split.get(personId) ?? defaultSplit(role));
  const at = new Date().toISOString();
  for (const b of ["tithing", "fun", "save", "stuff"] as const) if (s[b]) demo.ledger.push({ personId, bucket: b, cents: s[b], note, at });
  if (s.match) demo.ledger.push({ personId, bucket: "stuff", cents: s.match, note: `Parent match: ${note}`, at });
}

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
  async logPaycheck(personId: string, cents: number, note: string) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_log_paycheck", { p_person: personId, p_cents: cents, p_note: note }));
  },
  async takeOut(personId: string, bucket: Bucket, cents: number, note: string) {
    const sb = await supabaseServer();
    check(await sb.from("wos_ledger").insert({ family_id: await fam(sb), person_id: personId, bucket, amount_cents: -cents, note }));
  },
  async splits(people: Person[]) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_people").select("id, money_split")) ?? [];
    const saved = new Map(rows.map((r) => [r.id as string, r.money_split as Split | null]));
    return new Map(people.map((p) => [p.id, saved.get(p.id) ?? defaultSplit(p.role)]));
  },
  async setSplit(personId: string, split: Split) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_set_split", { p_person: personId, p_split: split }));
  },
  async ledger(limit: number) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_ledger").select("person_id, bucket, amount_cents, note, created_at").order("created_at", { ascending: false }).limit(limit)) ?? [];
    return rows.map((r) => ({ personId: r.person_id, bucket: r.bucket, cents: r.amount_cents, note: r.note, at: r.created_at }));
  },
};


export const family: FamilyData = hasSupabase ? supaData : demoData;
