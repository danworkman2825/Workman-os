import "server-only";
import { todayISO, weekdayIndex } from "./dates";
import { hasSupabase, supabaseServer } from "./supabase";
import type { Person } from "./types";

export type HomeworkItem = { id: string; personId: string; onDate: string; subject: string; detail: string | null; dueOn: string | null; done: boolean };
export type HomeworkDay = { personId: string; onDate: string; noHomework: boolean; checkedBy: string | null };

/** Who gets homework on the list: school-age kids (Leo, Rocky, Goldie). Rome isn't in school yet. */
export const hasHomework = (p: Pick<Person, "role">) => p.role === "teen" || p.role === "kid";
/** Monday to Friday. A day off school is one tap: "No homework today". */
export const isSchoolDay = (now = new Date()) => {
  const d = weekdayIndex(now);
  return d >= 1 && d <= 5;
};

export interface HomeworkData {
  /** Open items from any day, plus everything written down or finished since `since`. */
  items(since: string): Promise<HomeworkItem[]>;
  days(since: string): Promise<HomeworkDay[]>;
  add(i: { personId: string; subject: string; detail: string | null; dueOn: string | null }): Promise<void>;
  setDone(id: string, done: boolean): Promise<void>;
  remove(id: string): Promise<void>;
  setNone(personId: string, onDate: string, none: boolean): Promise<void>;
  check(personId: string, onDate: string, checked: boolean, parentId: string): Promise<void>;
}

/** Today's homework counts as done when the kid said there's none, or wrote something down and nothing is left open. */
export function homeworkDone(personId: string, items: HomeworkItem[], days: HomeworkDay[], date = todayISO()) {
  const day = days.find((d) => d.personId === personId && d.onDate === date);
  if (day?.noHomework) return true;
  const mine = items.filter((i) => i.personId === personId);
  const open = mine.filter((i) => !i.done);
  const touchedToday = mine.some((i) => i.onDate === date);
  return touchedToday && open.length === 0;
}

// ---------- Demo ----------
type Demo = { items: (HomeworkItem & { doneAt: string | null })[]; days: HomeworkDay[] };
const g = globalThis as unknown as { __wosHw?: Demo };
const demo = (g.__wosHw ??= {
  items: [
    { id: "w1", personId: "rocky", onDate: todayISO(), subject: "Math", detail: "Worksheet, page 42", dueOn: null, done: false, doneAt: null },
    { id: "w2", personId: "leo", onDate: todayISO(), subject: "Chemistry", detail: "Lab write-up", dueOn: null, done: true, doneAt: new Date().toISOString() },
    { id: "w3", personId: "leo", onDate: todayISO(), subject: "English", detail: "Read ch. 7-8", dueOn: null, done: false, doneAt: null },
  ],
  days: [],
});
const demoData: HomeworkData = {
  async items(since) {
    return demo.items.filter((i) => !i.done || i.onDate >= since || (i.doneAt ?? "") >= since);
  },
  async days(since) { return demo.days.filter((d) => d.onDate >= since); },
  async add(i) { demo.items.push({ ...i, id: `w${Date.now()}`, onDate: todayISO(), done: false, doneAt: null }); },
  async setDone(id, done) { const i = demo.items.find((x) => x.id === id); if (i) Object.assign(i, { done, doneAt: done ? new Date().toISOString() : null }); },
  async remove(id) { demo.items = demo.items.filter((x) => x.id !== id); },
  async setNone(personId, onDate, none) {
    const d = demo.days.find((x) => x.personId === personId && x.onDate === onDate);
    if (d) d.noHomework = none;
    else demo.days.push({ personId, onDate, noHomework: none, checkedBy: null });
  },
  async check(personId, onDate, checked, parentId) {
    const d = demo.days.find((x) => x.personId === personId && x.onDate === onDate);
    if (d) d.checkedBy = checked ? parentId : null;
    else demo.days.push({ personId, onDate, noHomework: false, checkedBy: checked ? parentId : null });
  },
};

// ---------- Supabase ----------
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
const supaData: HomeworkData = {
  async items(since) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_homework").select("*").or(`done.eq.false,on_date.gte.${since},done_at.gte.${since}`).order("created_at")) ?? [];
    return rows.map((r) => ({ id: r.id, personId: r.person_id, onDate: r.on_date, subject: r.subject, detail: r.detail, dueOn: r.due_on, done: r.done }));
  },
  async days(since) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_homework_days").select("person_id, on_date, no_homework, checked_by").gte("on_date", since)) ?? [];
    return rows.map((r) => ({ personId: r.person_id, onDate: r.on_date, noHomework: r.no_homework, checkedBy: r.checked_by }));
  },
  async add(i) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    check(await sb.from("wos_homework").insert({ family_id: fam, person_id: i.personId, on_date: todayISO(), subject: i.subject, detail: i.detail, due_on: i.dueOn }));
  },
  async setDone(id, done) {
    const sb = await supabaseServer();
    check(await sb.from("wos_homework").update({ done, done_at: done ? new Date().toISOString() : null }).eq("id", id));
  },
  async remove(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_homework").delete().eq("id", id));
  },
  async setNone(personId, onDate, none) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    check(await sb.from("wos_homework_days").upsert({ family_id: fam, person_id: personId, on_date: onDate, no_homework: none }, { onConflict: "person_id,on_date" }));
  },
  async check(personId, onDate, checked) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_homework_check", { p_person: personId, p_date: onDate, p_checked: checked }));
  },
};

const missing = (e: unknown) => ["42P01", "PGRST200", "PGRST202", "PGRST205", "42883"].includes((e as { code?: string })?.code ?? "");
async function soft<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch (e) { if (missing(e)) return fallback; throw e; }
}
/** False until the homework tables exist, so the Homework line doesn't appear before it can work. */
let ready: boolean | null = null;
export async function homeworkReady() {
  if (!hasSupabase) return true;
  if (ready) return true;
  ready = await soft(async () => { await supaData.days("2999-01-01"); return true; }, false);
  return ready;
}
const safeData: HomeworkData = {
  ...supaData,
  items: (s) => soft(() => supaData.items(s), []),
  days: (s) => soft(() => supaData.days(s), []),
};

export const homework: HomeworkData = hasSupabase ? safeData : demoData;
