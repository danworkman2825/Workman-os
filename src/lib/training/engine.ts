import { todayISO, weekdayIndex } from "@/lib/dates";
import { customize } from "./customize";
import { programByKey } from "./programs";
import type { TrainingLog, TrainingMark, TrainingPlan } from "./store";
import type { Metric, Program, Session, Week } from "./types";
import type { Workout } from "./workouts";

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}
export function addDaysISO(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const weekdayOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${iso}T12:00:00Z`));

export type SessionState = Session & { done: TrainingLog | null };
export type Daily = {
  session: SessionState;
  /** Days in a row with the daily routine done, counting today once it's done. */
  streak: number;
  last7: { date: string; done: boolean }[];
  total: number;
};
export type Best = { metric: Metric; best: number | null; first: number | null; last: number | null; history: { onDate: string; value: number; sessionKey: string | null }[] };

export type Athlete = {
  plan: TrainingPlan;
  program: Program;
  /** 1-based, clamped to the program. 0 before it starts. */
  weekNo: number;
  started: boolean;
  finished: boolean;
  week: Week;
  sessions: SessionState[];
  next: SessionState | null;
  doneThisWeek: number;
  todayIsDay: boolean;
  /** Sessions logged today (so the kid screen can celebrate). */
  doneToday: SessionState[];
  totalDone: number;
  totalDue: number;
  /** Weeks in a row (ending last completed week or this one) with every session done. */
  weekStreak: number;
  level: string | null;
  nextLevel: { name: string; inWeeks: number } | null;
  bests: Best[];
  daysToTarget: number | null;
  recent: (TrainingLog & { title: string; weekNo: number; open: boolean })[];
  weekly: { n: number; done: number; total: number }[];
  /** Optional sessions this week (shown, never counted against the week). */
  extras: SessionState[];
  /** The every-day routine, if the program has one. */
  daily: Daily | null;
};

/**
 * The workout planned for today, or null on a rest day. It's done once it's logged (today, or earlier in the week
 * by a kid who got ahead), and catching up on a missed one today counts as today's.
 */
export function workoutToday(a: Athlete | null | undefined): { session: SessionState; done: boolean } | null {
  if (!a || !a.started || a.finished) return null;
  const planned = a.sessions.filter((s) => s.dow === weekdayIndex());
  if (!planned.length) return null;
  return { session: planned.find((s) => !s.done) ?? planned[0], done: a.doneToday.length >= planned.length || planned.every((s) => s.done) };
}

export const dailyKey = (program: Program, date: string) => `${program.key}-daily-${date}`;

function weekNoOn(program: Program, startedOn: string | undefined, date: string) {
  if (!startedOn) return 1;
  return Math.max(1, Math.min(program.weeks.length, Math.floor(daysBetween(startedOn, date) / 7) + 1));
}

/** Find a session by key. Daily keys carry their date; startedOn picks that day's week. */
export function sessionByKey(program: Program, key: string, startedOn?: string): { week: Week; session: Session } | null {
  const prefix = `${program.key}-daily-`;
  if (program.daily && key.startsWith(prefix)) {
    const date = key.slice(prefix.length);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const week = program.weeks[weekNoOn(program, startedOn, date) - 1];
    return { week, session: { ...program.daily(week.n), key } };
  }
  for (const week of program.weeks) for (const session of week.sessions) if (session.key === key) return { week, session };
  return null;
}

const counts = (s: Session) => !s.optional;

export function better(metric: Metric, a: number, b: number) {
  return metric.lowerIsBetter ? a < b : a > b;
}

export function buildAthlete(plan: TrainingPlan, logs: TrainingLog[], marks: TrainingMark[], today = todayISO(), workouts: Workout[] = []): Athlete | null {
  const base = programByKey(plan.programKey);
  if (!base) return null;
  const mine = logs.filter((l) => l.planId === plan.id);
  const program = customize(base, plan, workouts, mine);
  const byKey = new Map(mine.map((l) => [l.sessionKey, l]));
  const elapsed = daysBetween(plan.startedOn, today);
  const started = elapsed >= 0;
  const raw = started ? Math.floor(elapsed / 7) + 1 : 0;
  const finished = raw > program.weeks.length;
  const weekNo = Math.max(1, Math.min(program.weeks.length, raw));
  const week = program.weeks[weekNo - 1];
  const all = week.sessions.map((s) => ({ ...s, done: byKey.get(s.key) ?? null }));
  const sessions = all.filter(counts);
  const extras = all.filter((s) => !counts(s));
  // Today's workout first; otherwise the earliest one still open this week.
  const dow = weekdayOf(today);
  const next = (started ? sessions.find((s) => !s.done && s.dow === dow) : undefined) ?? sessions.find((s) => !s.done) ?? null;
  const counted = (w: Week) => w.sessions.filter(counts);
  const prefix = `${program.key}-daily-`;
  const countedKeys = new Set(program.weeks.flatMap((w) => counted(w).map((x) => x.key)));
  const mainLogs = mine.filter((l) => countedKeys.has(l.sessionKey));

  let totalDue = 0;
  for (const w of program.weeks) if (w.n < weekNo || (w.n === weekNo && finished)) totalDue += counted(w).length;
  if (!finished) totalDue += sessions.filter((s) => s.done).length;

  let daily: Daily | null = null;
  if (program.daily) {
    const doneDays = new Set(mine.filter((l) => l.sessionKey.startsWith(prefix)).map((l) => l.sessionKey.slice(prefix.length)));
    const key = dailyKey(program, today);
    const session = program.daily(weekNo);
    let streak = 0;
    for (let d = doneDays.has(today) ? today : addDaysISO(today, -1); doneDays.has(d); d = addDaysISO(d, -1)) streak++;
    if (!session.removed || doneDays.has(today)) daily = {
      session: { ...session, key, done: byKey.get(key) ?? null },
      streak,
      last7: Array.from({ length: 7 }, (_, i) => { const date = addDaysISO(today, i - 6); return { date, done: doneDays.has(date) }; }),
      total: doneDays.size,
    };
  }

  let weekStreak = 0;
  const full = (w: Week) => counted(w).length > 0 && counted(w).every((s) => byKey.has(s.key));
  if (started) {
    let i = full(week) ? weekNo : weekNo - 1;
    while (i >= 1 && full(program.weeks[i - 1])) { weekStreak++; i--; }
  }

  const levels = program.levels ?? [];
  const cur = [...levels].reverse().find((l) => l.fromWeek <= weekNo) ?? null;
  const up = levels.find((l) => l.fromWeek > weekNo) ?? null;

  const bests: Best[] = program.metrics.map((metric) => {
    const history = marks.filter((m) => m.personId === plan.personId && m.metricKey === metric.key).sort((a, b) => a.onDate.localeCompare(b.onDate));
    const best = history.reduce<number | null>((acc, m) => (acc === null || better(metric, m.value, acc) ? m.value : acc), null);
    return { metric, best, first: history[0]?.value ?? null, last: history.at(-1)?.value ?? null, history: history.map((h) => ({ onDate: h.onDate, value: h.value, sessionKey: h.sessionKey })) };
  });

  const recent = [...mine]
    .sort((a, b) => b.onDate.localeCompare(a.onDate))
    .slice(0, 60)
    .map((l) => {
      const hit = sessionByKey(program, l.sessionKey, plan.startedOn);
      return { ...l, title: hit?.session.title ?? l.title ?? "Session", weekNo: hit?.week.n ?? 0, open: Boolean(hit) };
    });

  return {
    plan,
    program,
    weekNo: started ? weekNo : 0,
    started,
    finished,
    week,
    sessions,
    next,
    doneThisWeek: sessions.filter((s) => s.done).length,
    todayIsDay: plan.days.includes(weekdayIndex()),
    doneToday: sessions.filter((s) => s.done?.onDate === today),
    totalDone: mainLogs.length,
    totalDue: Math.max(totalDue, mainLogs.length),
    weekStreak,
    level: cur?.name ?? null,
    nextLevel: up ? { name: up.name, inWeeks: up.fromWeek - weekNo } : null,
    bests,
    daysToTarget: program.target ? daysBetween(today, program.target.date) : null,
    recent,
    weekly: program.weeks.map((w) => ({ n: w.n, total: counted(w).length, done: counted(w).filter((x) => byKey.has(x.key)).length })),
    extras,
    daily,
  };
}

/** Format a mark for display: inches as feet and inches past 36, seconds with 2 decimals for sprints. */
export function fmt(metric: Metric, v: number | null) {
  if (v === null) return "—";
  if (metric.unit === "in") {
    if (v >= 36) { const ft = Math.floor(v / 12); const inch = Math.round((v - ft * 12) * 10) / 10; return `${ft}' ${inch}"`; }
    return `${Math.round(v * 10) / 10}"`;
  }
  if (metric.unit === "s") return metric.lowerIsBetter ? `${v.toFixed(2)}s` : `${Math.round(v)}s`;
  if (metric.unit === "ft") return `${Math.round(v)} ft`;
  return `${Math.round(v)}`;
}

/** Parse what a kid or parent types: 6'4", 6 4, 76, 4.21 */
export function parseMark(metric: Metric, raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (metric.unit === "in") {
    const ftIn = t.match(/^(\d+)\s*(?:'|ft|\s)\s*(\d+(?:\.\d+)?)?\s*(?:"|in)?$/i);
    if (ftIn && (t.includes("'") || /ft/i.test(t) || /\s/.test(t))) return Number(ftIn[1]) * 12 + Number(ftIn[2] ?? 0);
  }
  const n = Number(t.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 && n < 100000 ? n : null;
}

export const KID_EFFORT = [
  { v: 2, label: "Easy" },
  { v: 4, label: "Good" },
  { v: 6, label: "Hard" },
  { v: 8, label: "Really hard" },
  { v: 10, label: "Everything" },
];
export const BODY_LABEL = { fresh: "Fresh", good: "Good", sore: "Sore", pain: "Something hurts" } as const;

/** Change since the first test, with a sign that always reads "better" as +/− the right way. */
export function fmtDelta(metric: Metric, delta: number) {
  const sign = delta < 0 ? "−" : "+";
  const v = Math.abs(delta);
  if (metric.unit === "s") return `${sign}${metric.lowerIsBetter ? v.toFixed(2) : Math.round(v)}s`;
  if (metric.unit === "in") return `${sign}${Math.round(v * 10) / 10}"`;
  if (metric.unit === "ft") return `${sign}${Math.round(v)} ft`;
  return `${sign}${Math.round(v)}`;
}
