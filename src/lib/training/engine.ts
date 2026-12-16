import { todayISO, weekdayIndex } from "@/lib/dates";
import { programByKey } from "./programs";
import type { TrainingLog, TrainingMark, TrainingPlan } from "./store";
import type { Metric, Program, Session, Week } from "./types";

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}
export function addDaysISO(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${iso}T12:00:00Z`));

export type SessionState = Session & { done: TrainingLog | null };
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
  recent: (TrainingLog & { title: string; weekNo: number })[];
  weekly: { n: number; done: number; total: number }[];
};

export function sessionByKey(program: Program, key: string): { week: Week; session: Session } | null {
  for (const week of program.weeks) for (const session of week.sessions) if (session.key === key) return { week, session };
  return null;
}

export function better(metric: Metric, a: number, b: number) {
  return metric.lowerIsBetter ? a < b : a > b;
}

export function buildAthlete(plan: TrainingPlan, logs: TrainingLog[], marks: TrainingMark[], today = todayISO()): Athlete | null {
  const program = programByKey(plan.programKey);
  if (!program) return null;
  const mine = logs.filter((l) => l.planId === plan.id);
  const byKey = new Map(mine.map((l) => [l.sessionKey, l]));
  const elapsed = daysBetween(plan.startedOn, today);
  const started = elapsed >= 0;
  const raw = started ? Math.floor(elapsed / 7) + 1 : 0;
  const finished = raw > program.weeks.length;
  const weekNo = Math.max(1, Math.min(program.weeks.length, raw));
  const week = program.weeks[weekNo - 1];
  const sessions = week.sessions.map((s) => ({ ...s, done: byKey.get(s.key) ?? null }));
  const next = sessions.find((s) => !s.done) ?? null;

  let totalDue = 0;
  for (const w of program.weeks) if (w.n < weekNo || (w.n === weekNo && finished)) totalDue += w.sessions.length;
  totalDue += sessions.filter((s) => s.done).length;

  let weekStreak = 0;
  const full = (w: Week) => w.sessions.every((s) => byKey.has(s.key));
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
    .slice(0, 8)
    .map((l) => {
      const hit = sessionByKey(program, l.sessionKey);
      return { ...l, title: hit?.session.title ?? "Session", weekNo: hit?.week.n ?? 0 };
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
    totalDone: mine.length,
    totalDue: Math.max(totalDue, mine.length),
    weekStreak,
    level: cur?.name ?? null,
    nextLevel: up ? { name: up.name, inWeeks: up.fromWeek - weekNo } : null,
    bests,
    daysToTarget: program.target ? daysBetween(today, program.target.date) : null,
    recent,
    weekly: program.weeks.map((w) => ({ n: w.n, total: w.sessions.length, done: w.sessions.filter((x) => byKey.has(x.key)).length })),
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
  return `${sign}${Math.round(v)}`;
}
