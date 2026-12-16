import "server-only";
import { todayISO } from "../dates";
import { hasSupabase, supabaseServer } from "../supabase";
import { exercise } from "./library";
import { addDays, dayPlan, defaultProfile, mondayOf, type MainLift, type Profile } from "./program";
import { e1rm, isPr, itemsFor, round5, type GymSession, type SessionItem, type SetRow } from "./progress";

export type NewSet = { exerciseKey: string; exOrder: number; setNo: number; weight: number | null; reps: number | null; meters: number | null; seconds: number | null; rpe: number | null };

/** Dad and Mom's training. One implementation per backend. */
export interface GymData {
  profile(personId: string, sexHint: "m" | "f"): Promise<Profile & { saved: boolean }>;
  saveProfile(p: Profile): Promise<void>;
  /** personIds null = the whole family (row security limits it to the signer's family). */
  sessions(personIds: string[] | null, fromISO: string): Promise<GymSession[]>;
  session(id: string): Promise<{ session: GymSession; sets: SetRow[] } | null>;
  start(s: Omit<GymSession, "id" | "status" | "startedAt" | "finishedAt" | "feel" | "notes">): Promise<string>;
  setItems(id: string, items: SessionItem[]): Promise<void>;
  /** Saves (or overwrites) one set and returns whether it's a PR. */
  logSet(session: GymSession, s: NewSet): Promise<{ isPr: boolean }>;
  deleteSet(sessionId: string, exOrder: number, setNo: number): Promise<void>;
  finish(id: string, feel: number | null, notes: string | null): Promise<void>;
  reopen(id: string): Promise<void>;
  /** Restart the session clock (for-time sessions start when you tap Go). */
  restart(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Every set a person has logged, newest first (optionally one exercise). */
  history(personId: string, exerciseKey?: string): Promise<SetRow[]>;
}

// ---------- Demo (server memory, seeded with three weeks of believable training) ----------
type Demo = { profiles: Map<string, Profile>; sessions: GymSession[]; sets: (SetRow & { personId: string })[] };
const g = globalThis as unknown as { __wosGym?: Demo };

const BASE: Record<string, number> = {
  rdl: 225, walking_lunge: 50, incline_db_press: 70, dips: 0, face_pull: 50, bulgarian_split_squat: 50, ham_curl: 90,
  pull_ups: 0, barbell_row: 185, db_curl: 35, tricep_pushdown: 60, dead_bug: 0,
};

function seedDemo(): Demo {
  const demo: Demo = { profiles: new Map(), sessions: [], sets: [] };
  const today = todayISO();
  const start = addDays(mondayOf(today), -14);
  const people: [string, "m" | "f", Partial<Record<MainLift, number>>, number, number][] = [
    ["dad", "m", { squat: 315, bench: 245, deadlift: 385, press: 155 }, 1, 1380],
    ["mom", "f", { squat: 175, bench: 105, deadlift: 215, press: 80 }, 0.55, 1560],
  ];
  for (const [pid, sex, tm, scale, fiveK] of people) {
    const prof: Profile = { ...defaultProfile(pid, sex, start), tm, fiveKs: fiveK, division: "doubles" };
    demo.profiles.set(pid, prof);
    let n = 0;
    for (let day = start; day < today; day = addDays(day, 1)) {
      n++;
      const plan = dayPlan(prof, day);
      if (plan.kind === "recover" || (pid === "mom" && n % 9 === 0)) continue;
      const history = demo.sets.filter((s) => s.personId === pid).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
      const items = itemsFor(plan, prof, history);
      const id = `s-${pid}-${day}`;
      const t0 = new Date(`${day}T${pid === "dad" ? "11" : "13"}:30:00Z`).getTime();
      demo.sessions.push({ id, personId: pid, onDate: day, planKey: plan.key, title: plan.title, kind: plan.kind, status: "done", items, startedAt: new Date(t0).toISOString(), finishedAt: new Date(t0 + plan.minutes * 60000).toISOString(), feel: 3 + (n % 3 === 0 ? 1 : 0), notes: null });
      items.forEach((it, i) => {
        const ex = exercise(it.key);
        for (let s = 1; s <= it.sets; s++) {
          const w = it.weight ?? (BASE[it.key] !== undefined ? round5(BASE[it.key] * scale) : null);
          const reps = it.repsTop ? (n % 2 ? it.repsTop : it.reps!) : it.reps ?? null;
          const pace = it.pace ?? (fiveK / 5 + 30);
          const meters = it.meters ?? null;
          const seconds = ex.measure === "distance" && meters ? Math.round((meters / 1000) * pace * (1 + ((s + n) % 3) * 0.01)) : ex.measure === "carry" ? null : it.seconds ?? null;
          const row = { personId: pid, sessionId: id, exerciseKey: it.key, exOrder: i, setNo: s, weight: ex.measure === "distance" || ex.measure === "time" ? null : w || null, reps: ex.measure === "load" || ex.measure === "body" ? reps : null, meters: ex.measure === "carry" || ex.measure === "distance" ? meters : null, seconds, rpe: null, loggedAt: new Date(t0 + (i * 6 + s) * 60000).toISOString(), onDate: day, isPr: false };
          row.isPr = isPr(row, demo.sets.filter((x) => x.personId === pid));
          demo.sets.push(row);
        }
      });
    }
  }
  return demo;
}
const demo = (g.__wosGym ??= seedDemo());

const demoData: GymData = {
  async profile(pid, sex) {
    const p = demo.profiles.get(pid);
    return p ? { ...p, saved: true } : { ...defaultProfile(pid, sex, todayISO()), saved: false };
  },
  async saveProfile(p) { demo.profiles.set(p.personId, p); },
  async sessions(ids, from) {
    return demo.sessions.filter((s) => (!ids || ids.includes(s.personId)) && s.onDate >= from).sort((a, b) => b.onDate.localeCompare(a.onDate) || b.startedAt.localeCompare(a.startedAt));
  },
  async session(id) {
    const s = demo.sessions.find((x) => x.id === id);
    return s ? { session: s, sets: demo.sets.filter((x) => x.sessionId === id) } : null;
  },
  async start(s) {
    const id = `s-${s.personId}-${Date.now()}`;
    demo.sessions.push({ ...s, id, status: "active", startedAt: new Date().toISOString(), finishedAt: null, feel: null, notes: null });
    return id;
  },
  async setItems(id, items) { const s = demo.sessions.find((x) => x.id === id); if (s) s.items = items; },
  async logSet(session, n) {
    const before = demo.sets.filter((x) => x.personId === session.personId && x.sessionId !== session.id);
    const pr = isPr(n, before);
    demo.sets = demo.sets.filter((x) => !(x.sessionId === session.id && x.exOrder === n.exOrder && x.setNo === n.setNo));
    demo.sets.push({ ...n, personId: session.personId, sessionId: session.id, isPr: pr, loggedAt: new Date().toISOString(), onDate: session.onDate });
    return { isPr: pr };
  },
  async deleteSet(sid, o, n) { demo.sets = demo.sets.filter((x) => !(x.sessionId === sid && x.exOrder === o && x.setNo === n)); },
  async finish(id, feel, notes) { const s = demo.sessions.find((x) => x.id === id); if (s) Object.assign(s, { status: "done", finishedAt: new Date().toISOString(), feel, notes }); },
  async reopen(id) { const s = demo.sessions.find((x) => x.id === id); if (s) Object.assign(s, { status: "active", finishedAt: null }); },
  async restart(id) { const s = demo.sessions.find((x) => x.id === id); if (s) s.startedAt = new Date().toISOString(); },
  async remove(id) { demo.sessions = demo.sessions.filter((x) => x.id !== id); demo.sets = demo.sets.filter((x) => x.sessionId !== id); },
  async history(pid, key) {
    return demo.sets.filter((x) => x.personId === pid && (!key || x.exerciseKey === key)).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
  },
};

// ---------- Supabase ----------
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
async function fam(sb: Sb) {
  const { data } = await sb.rpc("wos_my_family_id");
  return data as string;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toSession = (r: any): GymSession => ({
  id: r.id, personId: r.person_id, onDate: r.on_date, planKey: r.plan_key, title: r.title, kind: r.kind, status: r.status,
  items: r.items ?? [], startedAt: r.started_at, finishedAt: r.finished_at, feel: r.feel, notes: r.notes,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toSet = (r: any): SetRow => ({
  sessionId: r.session_id, exerciseKey: r.exercise_key, exOrder: r.ex_order, setNo: r.set_no,
  weight: r.weight == null ? null : Number(r.weight), reps: r.reps, meters: r.meters, seconds: r.seconds,
  rpe: r.rpe == null ? null : Number(r.rpe), isPr: r.is_pr, loggedAt: r.logged_at, onDate: r.wos_gym_sessions?.on_date ?? r.logged_at.slice(0, 10),
});

const supaData: GymData = {
  async profile(pid, sex) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_gym_profiles").select("*").eq("person_id", pid).maybeSingle();
    if (!data) return { ...defaultProfile(pid, sex, todayISO()), saved: false };
    return { personId: pid, sex: data.sex, division: data.division, startOn: data.start_on, raceOn: data.race_on, raceName: data.race_name, fiveKs: data.five_k_s, tm: data.tm ?? {}, saved: true };
  },
  async saveProfile(p) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gym_profiles").upsert({
      person_id: p.personId, family_id: await fam(sb), sex: p.sex, division: p.division, start_on: p.startOn, race_on: p.raceOn,
      race_name: p.raceName, five_k_s: p.fiveKs, tm: p.tm, updated_at: new Date().toISOString(),
    }));
  },
  async sessions(ids, from) {
    const sb = await supabaseServer();
    let q = sb.from("wos_gym_sessions").select("*");
    if (ids) q = q.in("person_id", ids);
    const rows = check(await q.gte("on_date", from).order("on_date", { ascending: false }).order("started_at", { ascending: false })) ?? [];
    return rows.map(toSession);
  },
  async session(id) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_gym_sessions").select("*").eq("id", id).maybeSingle();
    if (!data) return null;
    const sets = check(await sb.from("wos_gym_sets").select("*").eq("session_id", id)) ?? [];
    return { session: toSession(data), sets: sets.map((r) => toSet({ ...r, wos_gym_sessions: { on_date: data.on_date } })) };
  },
  async start(s) {
    const sb = await supabaseServer();
    const row = check(await sb.from("wos_gym_sessions").insert({
      family_id: await fam(sb), person_id: s.personId, on_date: s.onDate, plan_key: s.planKey, title: s.title, kind: s.kind, items: s.items,
    }).select("id").single());
    return (row as { id: string }).id;
  },
  async setItems(id, items) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gym_sessions").update({ items }).eq("id", id));
  },
  async logSet(session, n) {
    const sb = await supabaseServer();
    const before = await this.history(session.personId, n.exerciseKey);
    const pr = isPr(n, before.filter((r) => r.sessionId !== session.id));
    check(await sb.from("wos_gym_sets").upsert({
      family_id: await fam(sb), session_id: session.id, person_id: session.personId, exercise_key: n.exerciseKey, ex_order: n.exOrder, set_no: n.setNo,
      weight: n.weight, reps: n.reps, meters: n.meters, seconds: n.seconds, rpe: n.rpe, is_pr: pr, logged_at: new Date().toISOString(),
    }, { onConflict: "session_id,ex_order,set_no" }));
    return { isPr: pr };
  },
  async deleteSet(sid, o, n) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gym_sets").delete().eq("session_id", sid).eq("ex_order", o).eq("set_no", n));
  },
  async finish(id, feel, notes) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gym_sessions").update({ status: "done", finished_at: new Date().toISOString(), feel, notes }).eq("id", id));
  },
  async reopen(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gym_sessions").update({ status: "active", finished_at: null }).eq("id", id));
  },
  async restart(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gym_sessions").update({ started_at: new Date().toISOString() }).eq("id", id));
  },
  async remove(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_gym_sessions").delete().eq("id", id));
  },
  async history(pid, key) {
    const sb = await supabaseServer();
    let q = sb.from("wos_gym_sets").select("*, wos_gym_sessions(on_date)").eq("person_id", pid).order("logged_at", { ascending: false }).limit(3000);
    if (key) q = q.eq("exercise_key", key);
    return (check(await q) ?? []).map(toSet);
  },
};

export const gym: GymData = hasSupabase ? supaData : demoData;

/** Best estimated max per exercise from a history list. */
export function bests(rows: SetRow[]) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const v = e1rm(r.weight, r.reps);
    if (v > (m.get(r.exerciseKey) ?? 0)) m.set(r.exerciseKey, v);
  }
  return m;
}
