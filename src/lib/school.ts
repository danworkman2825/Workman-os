import "server-only";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { addDays } from "./calendar/time";
import { TZ, todayISO } from "./dates";
import { prizes } from "./prizes";
import { isOpen, planSync, type Known, type Plan, type Snapshot } from "./school-sync";
import { SEED_PEOPLE } from "./seed";
import { store } from "./store";
import { hasSupabase, supabaseServer } from "./supabase";
import type { Attendance, GradePoint, SchoolClass, SchoolWork, SyncLog } from "./types";

/**
 * School: each kid's classes, missing work and what's due. A parent's agent reads the school's site once
 * a day and sends it through the connector (school_sync_snapshot). Row security decides who sees whose:
 * parents see every kid, a kid sees their own, and attendance and the sync log are for parents.
 */
export interface SchoolData {
  classes(personId?: string): Promise<SchoolClass[]>; // this term only
  /** This term only. `open` leaves out what's finished. */
  work(personId?: string, open?: boolean): Promise<SchoolWork[]>;
  history(personId: string): Promise<GradePoint[]>;
  attendance(personId: string): Promise<Attendance[]>;
  syncs(personId: string, limit: number): Promise<SyncLog[]>;
  /** Everything a sync compares against. Old terms' classes too, so they can come back. */
  known(personId: string): Promise<Known>;
  save(personId: string, plan: Plan): Promise<void>;
  sayDone(workId: string, done: boolean): Promise<void>;
  points(): Promise<number>; // for each missing assignment that clears; 0 = off
  setPoints(n: number): Promise<void>;
}

// ---------- Demo ----------
type Demo = { classes: SchoolClass[]; work: SchoolWork[]; attendance: Attendance[]; history: GradePoint[]; syncs: SyncLog[]; points: number };
const g = globalThis as unknown as { __wosSchool?: Demo };
function seed(): Demo {
  const kid = SEED_PEOPLE.find((p) => p.role === "teen")!.id;
  const today = todayISO();
  const at = new Date().toISOString();
  const d: Demo = { classes: [], work: [], attendance: [], history: [], syncs: [], points: 0 };
  const rows: [string, string, string, number[]][] = [
    ["Chemistry", "Ms. Vale", "B-", [74, 75, 77, 76, 79, 81]],
    ["English", "Mr. Stone", "A-", [89, 89, 90, 90, 91, 92]],
    ["History", "Ms. Brook", "B", [85, 85, 84, 85, 85, 85]],
    ["Algebra", "Mr. Reed", "C+", [84, 83, 83, 81, 79, 78]],
    ["Weights", "Coach Field", "A", [97, 97, 98, 98, 98, 98]],
  ];
  rows.forEach(([courseName, teacher, letter, pts], i) => {
    const id = `sc${i}`;
    d.classes.push({ id, personId: kid, campusKey: `term-2|${courseName.toLowerCase()}`, termName: "Term 2", termStart: addDays(today, -40), termEnd: addDays(today, 30), courseName, teacher, period: String(i + 1), letter, percent: pts.at(-1)!, lastSyncedAt: at, archived: false });
    pts.forEach((percent, j) => d.history.push({ classId: id, onDate: addDays(today, -4 * (pts.length - 1 - j)), percent, letter }));
  });
  const work: [number, string, number, SchoolWork["status"]][] = [[0, "Lab 6 write-up", -12, "missing"], [3, "Worksheet 4.2", -9, "missing"], [1, "Essay draft", 2, "upcoming"], [2, "Chapter 9 quiz", 5, "upcoming"], [1, "Reading log", -15, "graded"]];
  work.forEach(([c, name, due, status], i) =>
    d.work.push({ id: `sw${i}`, personId: kid, classId: `sc${c}`, campusKey: `demo-${i}`, name, dueOn: addDays(today, due), status, score: status === "graded" ? 9 : null, possible: 10, firstSeenAt: at, resolvedAt: null, kidSaysDone: false, pointsGiven: 0, archived: false }),
  );
  const marks: [number, string, Attendance["kind"], Attendance["excused"]][] = [[-20, "Algebra", "absent", "false"], [-13, "Algebra", "tardy", "unknown"], [-6, "Chemistry", "absent", "true"]];
  marks.forEach(([n, course, kind, excused], i) => d.attendance.push({ id: `sa${i}`, personId: kid, campusKey: `demo-${i}`, onDate: addDays(today, n), period: null, course, kind, excused, note: null }));
  d.syncs.push({ id: "ss0", personId: kid, syncedAt: at, source: "infinite_campus", summary: "Algebra down 3", status: "ok", note: null });
  return d;
}
const demo = (g.__wosSchool ??= seed());
/** The demo's stand-in for the database's wos_school_people(). */
async function demoSees(personId: string) {
  const me = await store.me();
  return me ? me.role === "parent" || me.id === personId : SEED_PEOPLE.find((p) => p.id === personId)?.role !== "teen";
}
async function demoMine<T extends { personId: string }>(rows: T[], personId?: string) {
  const out: T[] = [];
  for (const r of rows) if ((!personId || r.personId === personId) && (await demoSees(r.personId))) out.push(r);
  return structuredClone(out);
}
function put<T>(list: T[], rows: T[], is: (a: T, b: T) => boolean) {
  for (const r of rows) {
    const i = list.findIndex((x) => is(x, r));
    if (i < 0) list.push(r);
    else list[i] = r;
  }
}
const demoData: SchoolData = {
  classes: (p) => demoMine(demo.classes.filter((c) => !c.archived), p),
  work: (p, open) => demoMine(demo.work.filter((w) => !w.archived && (!open || (isOpen(w.status) && !w.resolvedAt)) && demo.classes.some((c) => c.id === w.classId && !c.archived)), p),
  async history(p) {
    const ids = new Set((await this.classes(p)).map((c) => c.id));
    return demo.history.filter((h) => ids.has(h.classId)).sort((a, b) => a.onDate.localeCompare(b.onDate));
  },
  async attendance(p) { return (await demoMine(demo.attendance, p)).sort((a, b) => b.onDate.localeCompare(a.onDate)); },
  async syncs(p, n) { return (await demoMine(demo.syncs, p)).sort((a, b) => b.syncedAt.localeCompare(a.syncedAt)).slice(0, n); },
  async known(p) { return structuredClone({ classes: demo.classes.filter((c) => c.personId === p), work: demo.work.filter((w) => w.personId === p && !w.archived), attendance: demo.attendance.filter((a) => a.personId === p) }); },
  async save(p, plan) {
    put(demo.classes, plan.classes, (a, b) => a.id === b.id);
    put(demo.work, plan.work, (a, b) => a.id === b.id);
    const away = new Set(demo.classes.filter((c) => c.archived).map((c) => c.id));
    for (const w of demo.work) if (away.has(w.classId)) w.archived = true;
    put(demo.attendance, plan.attendance, (a, b) => a.id === b.id);
    put(demo.history, plan.history, (a, b) => a.classId === b.classId && a.onDate === b.onDate);
    for (const x of plan.points) await prizes.give(p, x.delta, x.reason);
    demo.syncs.push({ ...plan.sync, id: randomUUID() });
  },
  async sayDone(id, done) {
    const w = demo.work.find((x) => x.id === id && isOpen(x.status) && !x.resolvedAt && !x.archived);
    if (!w || !(await demoSees(w.personId))) throw new Error("not open");
    w.kidSaysDone = done;
  },
  async points() { return demo.points; },
  async setPoints(n) { demo.points = n; },
};

// ---------- Supabase ----------
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
type Row = Record<string, unknown>;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const toClass = (r: Row) =>
  ({ id: r.id, personId: r.person_id, campusKey: r.campus_key, termName: r.term_name, termStart: r.term_start, termEnd: r.term_end, courseName: r.course_name, teacher: r.teacher, period: r.period, letter: r.letter_grade, percent: num(r.percent), lastSyncedAt: r.last_synced_at, archived: r.archived }) as SchoolClass;
const toWork = (r: Row) =>
  ({ id: r.id, personId: r.person_id, classId: r.class_id, campusKey: r.campus_key, name: r.name, dueOn: r.due_on, status: r.status, score: num(r.score), possible: num(r.points_possible), firstSeenAt: r.first_seen_at, resolvedAt: r.resolved_at, kidSaysDone: r.kid_says_done, pointsGiven: r.points_given, archived: r.archived }) as SchoolWork;
const toAttendance = (r: Row) => ({ id: r.id, personId: r.person_id, campusKey: r.campus_key, onDate: r.on_date, period: r.period, course: r.course, kind: r.kind, excused: r.excused, note: r.note }) as Attendance;

/** Supabase answers 1,000 rows at most per request, and a sync must compare against all of them. */
async function all(page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>) {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await page(from, from + 999)) ?? [];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

const supaData: SchoolData = {
  async classes(p) {
    const sb = await supabaseServer();
    let q = sb.from("wos_school_classes").select("*").eq("archived", false).order("period").order("course_name");
    if (p) q = q.eq("person_id", p);
    return (check(await q) ?? []).map(toClass);
  },
  async work(p, open) {
    const sb = await supabaseServer();
    return (
      await all((a, b) => {
        let q = sb.from("wos_school_assignments").select("*").eq("archived", false).order("due_on").order("id").range(a, b);
        if (p) q = q.eq("person_id", p);
        if (open) q = q.in("status", ["missing", "upcoming"]).is("resolved_at", null);
        return q;
      })
    ).map(toWork);
  },
  async history(p) {
    const sb = await supabaseServer();
    const rows = await all((a, b) => sb.from("wos_school_grade_history").select("class_id, on_date, percent, letter").eq("person_id", p).gte("on_date", addDays(todayISO(), -120)).order("on_date").order("id").range(a, b));
    return rows.map((r) => ({ classId: r.class_id as string, onDate: r.on_date as string, percent: num(r.percent), letter: r.letter as string | null }));
  },
  async attendance(p) {
    const sb = await supabaseServer();
    return (await all((a, b) => sb.from("wos_school_attendance").select("*").eq("person_id", p).order("on_date", { ascending: false }).order("id").range(a, b))).map(toAttendance);
  },
  async syncs(p, n) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_school_sync").select("*").eq("person_id", p).order("synced_at", { ascending: false }).limit(n)) ?? [];
    return rows.map((r) => ({ id: r.id, personId: r.person_id, syncedAt: r.synced_at, source: r.source, summary: r.summary, status: r.status, note: r.note }));
  },
  async known(p) {
    const sb = await supabaseServer();
    const [classes, work, attendance] = await Promise.all([
      all((a, b) => sb.from("wos_school_classes").select("*").eq("person_id", p).order("id").range(a, b)),
      this.work(p),
      this.attendance(p),
    ]);
    return { classes: classes.map(toClass), work, attendance };
  },
  async save(p, plan) {
    const sb = await supabaseServer();
    check(
      await sb.rpc("wos_school_apply", {
        p_person: p,
        p: {
          classes: plan.classes.map((c) => ({ id: c.id, campus_key: c.campusKey, term_name: c.termName, term_start: c.termStart, term_end: c.termEnd, course_name: c.courseName, teacher: c.teacher, period: c.period, letter_grade: c.letter, percent: c.percent, last_synced_at: c.lastSyncedAt, archived: c.archived })),
          assignments: plan.work.map((w) => ({ id: w.id, class_id: w.classId, campus_key: w.campusKey, name: w.name, due_on: w.dueOn, status: w.status, score: w.score, points_possible: w.possible, resolved_at: w.resolvedAt, points_given: w.pointsGiven })),
          attendance: plan.attendance.map((a) => ({ id: a.id, campus_key: a.campusKey, on_date: a.onDate, period: a.period, course: a.course, kind: a.kind, excused: a.excused, note: a.note })),
          history: plan.history.map((h) => ({ class_id: h.classId, on_date: h.onDate, percent: h.percent, letter: h.letter })),
          points: plan.points,
          sync: { synced_at: plan.sync.syncedAt, summary: plan.sync.summary, status: plan.sync.status, note: plan.sync.note },
        },
      }),
    );
  },
  async sayDone(id, done) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_school_say_done", { p_id: id, p_done: done }));
  },
  async points() {
    const sb = await supabaseServer();
    return Number(check(await sb.from("wos_families").select("school_points").limit(1).maybeSingle())?.school_points ?? 0);
  },
  async setPoints(n) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_set_school_points", { p_points: n }));
  },
};

// Until the school tables exist, screens come back empty instead of breaking. A sync still reports the problem.
const missing = (e: unknown) => ["42P01", "42703", "PGRST200", "PGRST202", "PGRST204", "PGRST205", "42883"].includes((e as { code?: string })?.code ?? "");
async function soft<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch (e) { if (missing(e)) return fallback; throw e; }
}
const safeData: SchoolData = {
  ...supaData,
  classes: (p) => soft(() => supaData.classes(p), []),
  work: (p, open) => soft(() => supaData.work(p, open), []),
  history: (p) => soft(() => supaData.history(p), []),
  attendance: (p) => soft(() => supaData.attendance(p), []),
  syncs: (p, n) => soft(() => supaData.syncs(p, n), []),
  points: () => soft(() => supaData.points(), 0),
  known: (p) => supaData.known(p),
};
export const school: SchoolData = hasSupabase ? safeData : demoData;

export async function runSync(personId: string, snap: Snapshot): Promise<Plan> {
  const [known, points] = await Promise.all([school.known(personId), school.points()]);
  const plan = planSync(personId, snap, known, { now: new Date(), today: todayISO(), points, newId: randomUUID });
  await school.save(personId, plan);
  return plan;
}

// ---------- What the screens and the connector read ----------
/** Missing first, oldest first. */
export const missingWork = (work: SchoolWork[]) =>
  work.filter((w) => w.status === "missing" && !w.resolvedAt).sort((a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || a.name.localeCompare(b.name));
/** Due today through 7 days out, plus anything the kid turned in that the school hasn't marked yet. */
export const dueSoon = (work: SchoolWork[], today = todayISO()) =>
  work
    .filter((w) => w.status === "upcoming" && !w.resolvedAt && w.dueOn !== null && w.dueOn <= addDays(today, 7) && (w.dueOn >= today || w.kidSaysDone))
    .sort((a, b) => a.dueOn!.localeCompare(b.dueOn!) || a.name.localeCompare(b.name));
export const lowestGrade = (classes: SchoolClass[]) => classes.filter((c) => c.percent !== null).sort((a, b) => a.percent! - b.percent!)[0] ?? null;
export const gradeText = (c: Pick<SchoolClass, "letter" | "percent">) => [c.letter, c.percent !== null ? `${Math.round(c.percent)}%` : null].filter(Boolean).join(" ") || "no grade yet";

/** Up or down since a week ago (or the last read before that). Null until there's a week to compare. */
export function weekMove(c: SchoolClass, history: GradePoint[], today = todayISO()): number | null {
  const then = history.filter((h) => h.classId === c.id && h.percent !== null && h.onDate <= addDays(today, -7)).at(-1);
  return then && c.percent !== null ? c.percent - then.percent! : null;
}

/** This term's marks. */
export function termAttendance(rows: Attendance[], classes: SchoolClass[]) {
  const starts = classes.map((c) => c.termStart).filter((x): x is string => x !== null).sort();
  return starts.length ? rows.filter((a) => a.onDate >= starts[0]) : rows;
}

export type SchoolGlance = { missing: number; due: number; lowest: SchoolClass | null; updatedAt: string };
/** One line per kid who has school set up, for the menu, their page and the Parents screen. */
export const schoolGlance = cache(async (): Promise<Map<string, SchoolGlance>> => {
  const [classes, work] = await Promise.all([school.classes(), school.work(undefined, true)]);
  const out = new Map<string, SchoolGlance>();
  for (const id of new Set(classes.map((c) => c.personId))) {
    const mine = classes.filter((c) => c.personId === id);
    const ids = new Set(mine.map((c) => c.id));
    const w = work.filter((x) => ids.has(x.classId));
    out.set(id, { missing: missingWork(w).length, due: dueSoon(w).length, lowest: lowestGrade(mine), updatedAt: mine.map((c) => c.lastSyncedAt).sort().at(-1)! });
  }
  return out;
});

/** "today, 3:42 PM", "yesterday, 3:42 PM", "Mon, Jan 4, 3:42 PM" */
export function whenRead(iso: string, now = new Date()) {
  const at = new Date(iso);
  const day = todayISO(at);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(at);
  const label = day === todayISO(now) ? "today" : day === addDays(todayISO(now), -1) ? "yesterday" : dayLabel(day);
  return `${label}, ${time}`;
}
export const dayLabel = (iso: string, long = false) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...(long ? { weekday: "long" } : { weekday: "short", month: "short", day: "numeric" }) }).format(new Date(`${iso}T12:00:00Z`));
export const shortDate = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(`${iso}T12:00:00Z`));
