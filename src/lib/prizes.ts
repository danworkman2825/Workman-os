import "server-only";
import { hasSupabase, supabaseServer } from "./supabase";

export type Prize = { id: string; title: string; cost: number; forPerson: string | null };
export type PrizeAsk = { id: string; prizeId: string; personId: string; title: string; cost: number; status: "asked" | "yes" | "not_today"; createdAt: string };
export type Points = { points: number; held: number }; // held = asked for, waiting on a parent

export interface PrizeData {
  prizes(): Promise<Prize[]>;
  balances(): Promise<Map<string, Points>>;
  asks(): Promise<PrizeAsk[]>; // open ones plus the last few answers
  ask(prizeId: string, personId: string): Promise<void>;
  answer(askId: string, yes: boolean): Promise<void>;
  addPrize(p: { title: string; cost: number; forPerson: string | null }): Promise<void>;
  removePrize(id: string): Promise<void>;
  give(personId: string, delta: number, reason: string): Promise<void>;
  gigPoints(): Promise<Map<string, number>>; // gig id -> points it pays
  setGigPoints(gigId: string, points: number): Promise<void>;
}

// ---------- Demo ----------
type Demo = { prizes: (Prize & { active: boolean })[]; points: { personId: string; delta: number; reason: string }[]; asks: PrizeAsk[]; gig: Map<string, number> };
const g = globalThis as unknown as { __wosPrizes?: Demo };
const demo = (g.__wosPrizes ??= {
  prizes: ([["Extra bedtime story", 5], ["Pick the family movie", 10], ["Ice cream after dinner", 15], ["Pick Saturday breakfast", 15], ["Stay up 30 minutes late", 20], ["Day out with Dad", 50], ["Day out with Mom", 50], ["Friend sleepover", 60]] as const).map(
    ([title, cost], i) => ({ id: `z${i}`, title, cost, forPerson: null, active: true }),
  ),
  points: [
    { personId: "goldie", delta: 40, reason: "Tumbling goal" },
    { personId: "rocky", delta: 25, reason: "Gigs" },
    { personId: "rome", delta: 12, reason: "Helping" },
    { personId: "leo", delta: 30, reason: "Gigs" },
  ],
  asks: [],
  gig: new Map([["k2", 5], ["k3", 3], ["k4", 20]]),
});

const demoData: PrizeData = {
  async prizes() { return demo.prizes.filter((p) => p.active); },
  async balances() {
    const m = new Map<string, Points>();
    const get = (id: string) => m.get(id) ?? (m.set(id, { points: 0, held: 0 }), m.get(id)!);
    for (const p of demo.points) get(p.personId).points += p.delta;
    for (const a of demo.asks) if (a.status === "asked") get(a.personId).held += a.cost;
    return m;
  },
  async asks() { return [...demo.asks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)); },
  async ask(prizeId, personId) {
    const z = demo.prizes.find((p) => p.id === prizeId && p.active);
    const b = (await this.balances()).get(personId) ?? { points: 0, held: 0 };
    if (!z || b.points - b.held < z.cost) throw new Error("not enough points");
    demo.asks.push({ id: `a${Date.now()}`, prizeId, personId, title: z.title, cost: z.cost, status: "asked", createdAt: new Date().toISOString() });
  },
  async answer(id, yes) {
    const a = demo.asks.find((x) => x.id === id && x.status === "asked");
    if (!a) return;
    a.status = yes ? "yes" : "not_today";
    if (yes) demo.points.push({ personId: a.personId, delta: -a.cost, reason: a.title });
  },
  async addPrize(p) { demo.prizes.push({ ...p, id: `z${Date.now()}`, active: true }); },
  async removePrize(id) { const z = demo.prizes.find((p) => p.id === id); if (z) z.active = false; },
  async give(personId, delta, reason) { demo.points.push({ personId, delta, reason }); },
  async gigPoints() { return demo.gig; },
  async setGigPoints(id, n) { demo.gig.set(id, n); },
};

// ---------- Supabase ----------
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
async function fam(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  return (await sb.rpc("wos_my_family_id")).data as string;
}
const supaData: PrizeData = {
  async prizes() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_prizes").select("id, title, cost, for_person").eq("active", true).order("cost")) ?? [];
    return rows.map((r) => ({ id: r.id, title: r.title, cost: r.cost, forPerson: r.for_person }));
  },
  async balances() {
    const sb = await supabaseServer();
    const rows = (check(await sb.rpc("wos_points_balances")) ?? []) as { person_id: string; points: number; held: number }[];
    return new Map(rows.map((r) => [r.person_id, { points: Number(r.points), held: Number(r.held) }]));
  },
  async asks() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_prize_requests").select("id, prize_id, person_id, status, created_at, wos_prizes(title, cost)").order("created_at", { ascending: false }).limit(30)) ?? [];
    return rows.map((r) => {
      const z = (Array.isArray(r.wos_prizes) ? r.wos_prizes[0] : r.wos_prizes) as { title: string; cost: number } | null;
      return { id: r.id, prizeId: r.prize_id, personId: r.person_id, title: z?.title ?? "Prize", cost: z?.cost ?? 0, status: r.status, createdAt: r.created_at };
    });
  },
  async ask(prizeId, personId) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_ask_prize", { p_prize: prizeId, p_person: personId }));
  },
  async answer(id, yes) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_answer_prize", { p_request: id, p_yes: yes }));
  },
  async addPrize(p) {
    const sb = await supabaseServer();
    check(await sb.from("wos_prizes").insert({ family_id: await fam(sb), title: p.title, cost: p.cost, for_person: p.forPerson }));
  },
  async removePrize(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_prizes").update({ active: false }).eq("id", id));
  },
  async give(personId, delta, reason) {
    const sb = await supabaseServer();
    check(await sb.from("wos_points").insert({ family_id: await fam(sb), person_id: personId, delta, reason }));
  },
  async gigPoints() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_gigs").select("id, points").gt("points", 0)) ?? [];
    return new Map(rows.map((r) => [r.id as string, r.points as number]));
  },
  async setGigPoints(id, n) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gigs").update({ points: n }).eq("id", id));
  },
};

// Until the prize tables exist, reads come back empty instead of breaking pages.
const missing = (e: unknown) => ["42P01", "42703", "PGRST200", "PGRST202", "PGRST204", "PGRST205", "42883"].includes((e as { code?: string })?.code ?? "");
async function soft<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch (e) { if (missing(e)) return fallback; throw e; }
}
const safeData: PrizeData = {
  ...supaData,
  prizes: () => soft(() => supaData.prizes(), []),
  balances: () => soft(() => supaData.balances(), new Map()),
  asks: () => soft(() => supaData.asks(), []),
  gigPoints: () => soft(() => supaData.gigPoints(), new Map()),
};

export const prizes: PrizeData = hasSupabase ? safeData : demoData;
export const storeReady = async () => (await prizes.prizes()).length > 0 || !hasSupabase;
