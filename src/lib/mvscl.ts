import "server-only";
import { todayISO, weekStartISO } from "./dates";
import { hasSupabase, supabaseServer } from "./supabase";
import { MOODS, PILLARS, type Mood, type Pillar, type Role } from "./types";

export type Rating = 1 | 2 | 3; // needs love, steady, strong
export const RATING_LABEL: Record<Rating, string> = { 3: "Strong", 2: "Steady", 1: "Needs love" };

export type Habit = { id: string; personId: string; pillar: Pillar; title: string };
export type CheckinNote = { pillar: Pillar; question: string; answer: string; private: boolean };
export type Checkin = {
  personId: string;
  weekOf: string;
  ratings: Partial<Record<Pillar, Rating>>;
  notes: CheckinNote[];
  focusPillar: Pillar | null;
  focusText: string | null;
};
export type MoodPoint = { personId: string; onDate: string; level: Mood };

export interface MvsclData {
  habits(personId: string): Promise<Habit[]>;
  /** habit id -> dates done, since a date */
  habitLogs(personId: string, since: string): Promise<Map<string, Set<string>>>;
  setHabitDone(habitId: string, onDate: string, done: boolean): Promise<void>;
  addHabit(h: Omit<Habit, "id">): Promise<void>;
  removeHabit(id: string): Promise<void>;
  /** Check-ins the viewer may read (own, or everyone's for parents), newest first. */
  checkins(since: string): Promise<Checkin[]>;
  checkedIn(weekOf: string): Promise<Set<string>>;
  saveCheckin(c: Checkin): Promise<void>;
  /** Parents only. */
  moodHistory(days: number): Promise<MoodPoint[]>;
}

export function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------- The rotating question: one per pillar, changes every week. ----------
const GROWN: Record<Pillar, string[]> = {
  mind: ["What did you learn this week that changed how you think?", "What's taking up too much of your head right now?", "What's one thing you want to understand better?"],
  vitality: ["How did your body feel this week, honestly?", "What got in the way of sleep or training?", "What's one thing you'll do for your energy next week?"],
  soul: ["Where did you feel close to God this week?", "What are you grateful for right now?", "What's weighing on your heart?"],
  character: ["When did you do the right thing when it was hard?", "Who do you owe an apology or a thank-you?", "Where did you keep your word this week?"],
  legacy: ["What did you build or give this week that will last?", "Who did you show up for?", "What do you want the family to remember about this week?"],
};
const KID: Record<Pillar, string[]> = {
  mind: ["What's something new you learned?", "What was hard to figure out this week?", "What do you want to learn about next?"],
  vitality: ["What made your body feel strong?", "Did you get good sleep this week?", "What's your favorite way to move?"],
  soul: ["What made you happy this week?", "What are you thankful for?", "When did you feel calm and safe?"],
  character: ["When were you kind to someone?", "What's something hard you didn't quit?", "When did you tell the truth even if it was hard?"],
  legacy: ["How did you help the family this week?", "Who did you make smile?", "What are you proud of?"],
};

export function questionFor(pillar: Pillar, role: Role, weekOf: string) {
  const bank = role === "parent" || role === "teen" ? GROWN : KID;
  const weekNo = Math.floor(new Date(`${weekOf}T12:00:00Z`).getTime() / (7 * 864e5));
  const list = bank[pillar];
  return list[(weekNo + PILLARS.indexOf(pillar)) % list.length];
}

/** Who may mark an answer private: Leo and the parents. Kids' answers go to Mom and Dad. */
export const canKeepPrivate = (role: Role) => role === "teen" || role === "parent";

const DEFAULT_HABITS: Record<"grown" | "kid", Record<Pillar, string>> = {
  grown: { mind: "Read 20 minutes", vitality: "Train", soul: "Scripture and prayer", character: "Do the hard thing first", legacy: "Real time with the kids" },
  kid: { mind: "Read 15 minutes", vitality: "Move for 30 minutes", soul: "Say a prayer", character: "One kind thing", legacy: "Help without being asked" },
};
export function starterHabits(personId: string, role: Role): Omit<Habit, "id">[] {
  const set = DEFAULT_HABITS[role === "parent" || role === "teen" ? "grown" : "kid"];
  return PILLARS.map((p) => ({ personId, pillar: p, title: set[p] }));
}

// ---------- Mood trends ----------
export const MOOD_SCORE: Record<Mood, number> = { rough: 1, meh: 2, okay: 3, good: 4, great: 5 };

export type MoodTrend = { weeks: { weekOf: string; avg: number | null }[]; dip: boolean; last7: (Mood | null)[] };

/** Weekly averages for the last 6 weeks. Flag a dip when the last two weeks with taps both sit below "okay",
 *  or both run at least a full step under the person's earlier weeks. */
export function moodTrend(points: MoodPoint[], personId: string, today = todayISO()): MoodTrend {
  const mine = points.filter((p) => p.personId === personId);
  const thisWeek = weekStartISO();
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(thisWeek, -7 * (5 - i))).map((weekOf) => {
    const end = addDays(weekOf, 7);
    const vals = mine.filter((p) => p.onDate >= weekOf && p.onDate < end).map((p) => MOOD_SCORE[p.level]);
    return { weekOf, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
  });
  const withData = weeks.filter((w) => w.avg !== null) as { weekOf: string; avg: number }[];
  let dip = false;
  if (withData.length >= 2) {
    const [a, b] = withData.slice(-2).map((w) => w.avg);
    const earlier = withData.slice(0, -2).map((w) => w.avg);
    const base = earlier.length ? earlier.reduce((x, y) => x + y, 0) / earlier.length : null;
    dip = (a < 3 && b < 3) || (base !== null && a <= base - 1 && b <= base - 1);
  }
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => mine.find((p) => p.onDate === d)?.level ?? null);
  return { weeks, dip, last7 };
}

// ---------- Demo ----------
type Demo = { habits: Habit[]; logs: Set<string>; checkins: Checkin[]; moods: MoodPoint[] };
const g = globalThis as unknown as { __wosMvscl?: Demo };
function seed(): Demo {
  const today = todayISO();
  const habits: Habit[] = [
    ...starterHabits("dad", "parent").map((h, i) => ({ ...h, id: `hd${i}` })),
    ...starterHabits("mom", "parent").map((h, i) => ({ ...h, id: `hm${i}` })),
    ...starterHabits("leo", "teen").map((h, i) => ({ ...h, id: `hl${i}` })),
  ];
  const logs = new Set<string>();
  // Dad: a solid run with a couple of misses, today partly done.
  for (let back = 1; back <= 9; back++) for (let i = 0; i < 5; i++) if ((back + i) % 7 !== 0) logs.add(`hd${i}|${addDays(today, -back)}`);
  logs.add(`hd0|${today}`); logs.add(`hd2|${today}`);
  const week = weekStartISO();
  const rate = (r: Rating[]): Partial<Record<Pillar, Rating>> => Object.fromEntries(PILLARS.map((p, i) => [p, r[i]]));
  const checkins: Checkin[] = [];
  const history: Record<string, Rating[][]> = {
    dad: [[2, 3, 2, 2, 3], [3, 2, 2, 3, 3], [2, 2, 1, 2, 3]],
    mom: [[3, 2, 3, 3, 3], [2, 2, 3, 3, 2], [3, 1, 3, 2, 3]],
    leo: [[2, 3, 2, 2, 2], [2, 3, 1, 2, 2], [3, 3, 2, 3, 2]],
    rocky: [[3, 3, 2, 2, 3], [2, 3, 2, 1, 2]],
    goldie: [[3, 2, 3, 3, 3], [2, 2, 2, 2, 2], [2, 1, 2, 2, 2]],
  };
  for (const [pid, list] of Object.entries(history))
    list.forEach((r, i) => checkins.push({ personId: pid, weekOf: addDays(week, -7 * (i + 1)), ratings: rate(r), notes: [], focusPillar: PILLARS[r.indexOf(Math.min(...r) as Rating)], focusText: null }));
  checkins.find((c) => c.personId === "dad")!.focusText = "Phone down at dinner, in bed by 10:30.";
  const moods: MoodPoint[] = [];
  const pattern: Record<string, number[]> = { dad: [4, 4, 3, 4, 5, 4], mom: [4, 5, 4, 4, 4, 4], leo: [3, 4, 3, 4, 3, 4], rocky: [5, 4, 4, 5, 4, 5], goldie: [4, 4, 4, 3, 2, 2] };
  for (const [pid, wk] of Object.entries(pattern))
    for (let back = 1; back <= 40; back++) {
      const w = wk[5 - Math.floor(back / 7)] ?? 4;
      const lvl = Math.max(1, Math.min(5, w + ((back * 7 + pid.length) % 3 === 0 ? -1 : 0)));
      if (back % 4 !== 0) moods.push({ personId: pid, onDate: addDays(today, -back), level: MOODS[lvl - 1] });
    }
  return { habits, logs, checkins, moods };
}
const demo = (g.__wosMvscl ??= seed());

const demoData: MvsclData = {
  async habits(pid) { return demo.habits.filter((h) => h.personId === pid); },
  async habitLogs(pid, since) {
    const out = new Map<string, Set<string>>();
    for (const h of demo.habits.filter((x) => x.personId === pid)) out.set(h.id, new Set());
    for (const k of demo.logs) { const [id, d] = k.split("|"); if (d >= since && out.has(id)) out.get(id)!.add(d); }
    return out;
  },
  async setHabitDone(id, d, done) { if (done) demo.logs.add(`${id}|${d}`); else demo.logs.delete(`${id}|${d}`); },
  async addHabit(h) { demo.habits.push({ ...h, id: `h${Date.now()}` }); },
  async removeHabit(id) { demo.habits = demo.habits.filter((h) => h.id !== id); },
  async checkins(since) { return demo.checkins.filter((c) => c.weekOf >= since).sort((a, b) => b.weekOf.localeCompare(a.weekOf)); },
  async checkedIn(w) { return new Set(demo.checkins.filter((c) => c.weekOf === w).map((c) => c.personId)); },
  async saveCheckin(c) {
    demo.checkins = demo.checkins.filter((x) => !(x.personId === c.personId && x.weekOf === c.weekOf));
    demo.checkins.push(c);
  },
  async moodHistory(days) {
    const { store } = await import("./store");
    const since = addDays(todayISO(), -days);
    const today = await store.moods(todayISO());
    return [...demo.moods.filter((m) => m.onDate >= since), ...[...today].map(([personId, level]) => ({ personId, onDate: todayISO(), level }))];
  },
};

// ---------- Supabase ----------
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
const supaData: MvsclData = {
  async habits(pid) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_habits").select("id, person_id, pillar, title").eq("person_id", pid).eq("active", true).order("created_at")) ?? [];
    return rows.map((r) => ({ id: r.id, personId: r.person_id, pillar: r.pillar, title: r.title }));
  },
  async habitLogs(pid, since) {
    const sb = await supabaseServer();
    const habits = await this.habits(pid);
    const out = new Map<string, Set<string>>(habits.map((h) => [h.id, new Set<string>()]));
    if (!habits.length) return out;
    const rows = check(await sb.from("wos_habit_logs").select("habit_id, on_date").in("habit_id", habits.map((h) => h.id)).gte("on_date", since)) ?? [];
    for (const r of rows) out.get(r.habit_id)?.add(r.on_date);
    return out;
  },
  async setHabitDone(id, d, done) {
    const sb = await supabaseServer();
    if (done) {
      const { data: fam } = await sb.rpc("wos_my_family_id");
      check(await sb.from("wos_habit_logs").upsert({ habit_id: id, family_id: fam, on_date: d }, { onConflict: "habit_id,on_date", ignoreDuplicates: true }));
    } else check(await sb.from("wos_habit_logs").delete().eq("habit_id", id).eq("on_date", d));
  },
  async addHabit(h) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    check(await sb.from("wos_habits").insert({ family_id: fam, person_id: h.personId, pillar: h.pillar, title: h.title }));
  },
  async removeHabit(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_habits").update({ active: false }).eq("id", id));
  },
  async checkins(since) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_checkins").select("id, person_id, week_of, focus_pillar, focus_text").gte("week_of", since).order("week_of", { ascending: false })) ?? [];
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [ratings, notes] = await Promise.all([
      sb.from("wos_checkin_ratings").select("checkin_id, pillar, rating").in("checkin_id", ids),
      sb.from("wos_checkin_notes").select("checkin_id, pillar, question, answer, private").in("checkin_id", ids),
    ]);
    return rows.map((r) => ({
      personId: r.person_id,
      weekOf: r.week_of,
      focusPillar: r.focus_pillar,
      focusText: r.focus_text,
      ratings: Object.fromEntries((ratings.data ?? []).filter((x) => x.checkin_id === r.id).map((x) => [x.pillar, x.rating])),
      notes: (notes.data ?? []).filter((x) => x.checkin_id === r.id).map((x) => ({ pillar: x.pillar, question: x.question, answer: x.answer, private: x.private })),
    }));
  },
  async checkedIn(w) {
    const sb = await supabaseServer();
    const rows = (check(await sb.rpc("wos_checkin_status", { p_week: w })) ?? []) as { person_id: string }[];
    return new Set(rows.map((r) => r.person_id));
  },
  async saveCheckin(c) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_save_checkin", {
      p_person: c.personId,
      p_week: c.weekOf,
      p_ratings: Object.entries(c.ratings).map(([pillar, rating]) => ({ pillar, rating })),
      p_notes: c.notes,
      p_focus_pillar: c.focusPillar,
      p_focus_text: c.focusText,
    }));
  },
  async moodHistory(days) {
    const sb = await supabaseServer();
    const rows = (check(await sb.rpc("wos_mood_history", { p_days: days })) ?? []) as { person_id: string; on_date: string; level: Mood }[];
    return rows.map((r) => ({ personId: r.person_id, onDate: r.on_date, level: r.level }));
  },
};

// Until the MVSCL tables exist, reads come back empty instead of breaking the page.
const missing = (e: unknown) => ["42P01", "PGRST202", "PGRST205", "42883"].includes((e as { code?: string })?.code ?? "");
async function soft<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch (e) { if (missing(e)) return fallback; throw e; }
}
const safeData: MvsclData = {
  ...supaData,
  habits: (pid) => soft(() => supaData.habits(pid), []),
  habitLogs: (pid, since) => soft(() => supaData.habitLogs.call(supaData, pid, since), new Map()),
  checkins: (since) => soft(() => supaData.checkins(since), []),
  checkedIn: (w) => soft(() => supaData.checkedIn(w), new Set()),
  moodHistory: (d) => soft(() => supaData.moodHistory(d), []),
};

export const mvscl: MvsclData = hasSupabase ? safeData : demoData;
