import "server-only";
import { todayISO } from "@/lib/dates";
import { hasSupabase, supabaseServer } from "@/lib/supabase";

export type Body = "fresh" | "good" | "sore" | "pain";
export const BODIES: Body[] = ["fresh", "good", "sore", "pain"];

export type TrainingPlan = { id: string; personId: string; programKey: string; startedOn: string; days: number[]; active: boolean };
export type TrainingLog = {
  id: string;
  planId: string;
  personId: string;
  sessionKey: string;
  onDate: string;
  effort: number | null;
  body: Body | null;
  minutes: number | null;
  note: string | null;
  /** Saved only for workouts that aren't in the plan. */
  title?: string | null;
};
export type TrainingMark = { id: string; personId: string; metricKey: string; value: number; onDate: string; sessionKey: string | null };

export type LogInput = {
  planId: string;
  personId: string;
  sessionKey: string;
  effort: number | null;
  body: Body | null;
  minutes: number | null;
  note: string | null;
  doneBy: string | null;
  title?: string;
  /** The day it was done, when that isn't today. */
  onDate?: string;
  marks: { metricKey: string; value: number }[];
};

export interface TrainingData {
  plans(): Promise<TrainingPlan[]>;
  logs(sinceISO?: string): Promise<TrainingLog[]>;
  marks(): Promise<TrainingMark[]>;
  logSession(input: LogInput): Promise<void>;
  undoSession(planId: string, sessionKey: string): Promise<void>;
  savePlan(p: { personId: string; programKey: string; startedOn: string; days: number[] }): Promise<void>;
  setPlanActive(id: string, active: boolean): Promise<void>;
}

// ---------- Demo (server memory) ----------
type Demo = { plans: TrainingPlan[]; logs: TrainingLog[]; marks: TrainingMark[] };
const g = globalThis as unknown as { __wosTraining?: Demo };
function seed(): Demo {
  return {
    plans: [
      { id: "tp-leo", personId: "leo", programKey: "leo-track-2027", startedOn: "2026-12-21", days: [1, 2, 4, 6], active: true },
      { id: "tp-rocky", personId: "rocky", programKey: "rocky-all-sport", startedOn: "2026-12-14", days: [1, 2, 4, 6], active: true },
      { id: "tp-goldie", personId: "goldie", programKey: "goldie-tumble", startedOn: "2026-12-14", days: [2, 4, 6], active: true },
      { id: "tp-rome", personId: "rome", programKey: "rome-play-lab", startedOn: "2026-12-14", days: [1, 3, 5], active: true },
    ],
    logs: [],
    marks: [],
  };
}
const demo = (g.__wosTraining ??= seed());
let n = 0;
const id = (p: string) => `${p}${Date.now()}${n++}`;

const demoData: TrainingData = {
  async plans() { return demo.plans.filter((p) => p.active); },
  async logs(since) { return demo.logs.filter((l) => !since || l.onDate >= since); },
  async marks() { return demo.marks; },
  async logSession(x) {
    demo.logs = demo.logs.filter((l) => !(l.planId === x.planId && l.sessionKey === x.sessionKey));
    const onDate = x.onDate ?? todayISO();
    demo.logs.push({ id: id("tl"), planId: x.planId, personId: x.personId, sessionKey: x.sessionKey, onDate, effort: x.effort, body: x.body, minutes: x.minutes, note: x.note, title: x.title ?? null });
    demo.marks = demo.marks.filter((m) => !(m.personId === x.personId && m.sessionKey === x.sessionKey));
    for (const m of x.marks) demo.marks.push({ id: id("tm"), personId: x.personId, metricKey: m.metricKey, value: m.value, onDate, sessionKey: x.sessionKey });
  },
  async undoSession(planId, key) {
    const log = demo.logs.find((l) => l.planId === planId && l.sessionKey === key);
    demo.logs = demo.logs.filter((l) => l !== log);
    if (log) demo.marks = demo.marks.filter((m) => !(m.personId === log.personId && m.sessionKey === key));
  },
  async savePlan(p) {
    const cur = demo.plans.find((x) => x.personId === p.personId && x.active);
    if (cur && cur.programKey === p.programKey) return void Object.assign(cur, p);
    if (cur) cur.active = false;
    demo.plans.push({ id: id("tp"), active: true, ...p });
  },
  async setPlanActive(planId, active) {
    const p = demo.plans.find((x) => x.id === planId);
    if (p) p.active = active;
  },
};

// ---------- Supabase ----------
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}

const supaData: TrainingData = {
  async plans() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_training_plans").select("*").eq("active", true)) ?? [];
    return rows.map((r) => ({ id: r.id, personId: r.person_id, programKey: r.program_key, startedOn: r.started_on, days: r.days ?? [], active: r.active }));
  },
  async logs(since) {
    const sb = await supabaseServer();
    let q = sb.from("wos_training_logs").select("*").order("on_date");
    if (since) q = q.gte("on_date", since);
    const rows = check(await q) ?? [];
    return rows.map((r) => ({
      id: r.id, planId: r.plan_id, personId: r.person_id, sessionKey: r.session_key, onDate: r.on_date,
      effort: r.effort, body: r.body, minutes: r.minutes, note: r.note, title: r.title ?? null,
    }));
  },
  async marks() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_training_marks").select("*").order("on_date")) ?? [];
    return rows.map((r) => ({ id: r.id, personId: r.person_id, metricKey: r.metric_key, value: Number(r.value), onDate: r.on_date, sessionKey: r.session_key }));
  },
  async logSession(x) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    const onDate = x.onDate ?? todayISO();
    check(await sb.from("wos_training_logs").upsert(
      { family_id: fam, plan_id: x.planId, person_id: x.personId, session_key: x.sessionKey, on_date: onDate, effort: x.effort, body: x.body, minutes: x.minutes, note: x.note, done_by: x.doneBy, ...(x.title ? { title: x.title } : {}) },
      { onConflict: "plan_id,session_key" },
    ));
    check(await sb.from("wos_training_marks").delete().eq("person_id", x.personId).eq("session_key", x.sessionKey));
    if (x.marks.length)
      check(await sb.from("wos_training_marks").insert(
        x.marks.map((m) => ({ family_id: fam, person_id: x.personId, metric_key: m.metricKey, value: m.value, on_date: onDate, session_key: x.sessionKey })),
      ));
  },
  async undoSession(planId, key) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_training_logs").select("person_id").eq("plan_id", planId).eq("session_key", key).maybeSingle();
    check(await sb.from("wos_training_logs").delete().eq("plan_id", planId).eq("session_key", key));
    if (data) check(await sb.from("wos_training_marks").delete().eq("person_id", data.person_id).eq("session_key", key));
  },
  async savePlan(p) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    // Same program: move the start date or days and keep the history. New program: retire the old plan.
    const { data: cur } = await sb.from("wos_training_plans").select("id, program_key").eq("person_id", p.personId).eq("active", true).maybeSingle();
    if (cur && cur.program_key === p.programKey) {
      check(await sb.from("wos_training_plans").update({ started_on: p.startedOn, days: p.days }).eq("id", cur.id));
      return;
    }
    if (cur) check(await sb.from("wos_training_plans").update({ active: false }).eq("id", cur.id));
    check(await sb.from("wos_training_plans").insert({ family_id: fam, person_id: p.personId, program_key: p.programKey, started_on: p.startedOn, days: p.days }));
  },
  async setPlanActive(planId, active) {
    const sb = await supabaseServer();
    check(await sb.from("wos_training_plans").update({ active }).eq("id", planId));
  },
};

export const training: TrainingData = hasSupabase ? supaData : demoData;
