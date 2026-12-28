import { isOnceAWeek } from "@/lib/jobs";
import type { DayItem } from "@/lib/types";
import { workoutToday, type Athlete } from "./engine";
import type { Block, Item, Metric, Program, Session } from "./types";

/**
 * A kid's training for today as one workout: what's planned, the every-day routine, and their fitness jobs.
 * It's worked out fresh each time, so the plan, the jobs, points and streaks all stay where they are.
 */
export type TodayPart = {
  /** "plan" and "daily" are logged as training. "jobs" are only checked off. */
  kind: "plan" | "daily" | "jobs";
  title: string;
  minutes: number;
  done: boolean;
  blocks: Block[];
  /** Where each move sits in the whole workout ("block.move"). */
  keys: string[];
  /** For plan and daily: what gets logged. */
  sessionKey?: string;
  /** Jobs this part checks off, by the move that does it. No key means the whole part does. */
  jobs: { id: string; title: string; done: boolean; key?: string }[];
};
export type Today = {
  title: string;
  minutes: number;
  parts: TodayPart[];
  done: boolean;
  /** Moves already done, by key. */
  doneKeys: string[];
  session: Session;
  metrics: Metric[];
};

type Covers = keyof NonNullable<Program["covers"]>;
export const coversJob = (program: Program, by: Covers, title: string) => Boolean(program.covers?.[by]?.test(title));

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const minutesIn = (title: string) => Number(title.match(/\b(\d{1,3})\s*(?:min|mins|minutes?)\b/i)?.[1] ?? 0);

/** "40 pushups" is the move Pushups, 40 of them. "20 min stretches" is Stretches for 20 min. */
export function jobMove(title: string): Item {
  const min = title.match(/^(\d{1,3})\s*(?:min|mins|minutes?)\s+(?:of\s+)?(.+)$/i);
  if (min) return { name: cap(min[2]), dose: `${min[1]} min`, kind: "mobility" };
  const reps = title.match(/^(\d{1,4})\s+(.+)$/);
  if (reps) return { name: cap(reps[2]), dose: `${reps[1]} reps`, kind: "conditioning" };
  return { name: cap(title), dose: "1 time", kind: "conditioning" };
}

/** Null when there's nothing to do today. */
export function trainingToday(a: Athlete | null | undefined, items: DayItem[]): Today | null {
  const open = items.filter((i) => i.fitness && !i.id.startsWith("tr:") && !isOnceAWeek(i));
  const parts: Omit<TodayPart, "keys">[] = [];
  // A job that another part already covers is folded into it, unless that part is logged and the job still isn't done.
  const fold = (by: Covers, logged: boolean) => {
    const mine = a ? open.filter((j) => coversJob(a.program, by, j.title) && (j.done || !logged)) : [];
    for (const j of mine) open.splice(open.indexOf(j), 1);
    return mine.map(({ id, title, done }) => ({ id, title, done }));
  };

  const planned = workoutToday(a);
  if (a && planned) {
    const due = a.sessions.filter((s) => s.dow === planned.session.dow);
    const list = planned.done && !due.every((s) => s.done) ? a.doneToday : due;
    list.forEach((s, i) =>
      parts.push({
        kind: "plan", title: list.length > 1 ? s.title : "Main workout", minutes: s.minutes, done: Boolean(s.done), blocks: s.blocks, sessionKey: s.key,
        jobs: i ? [] : fold("plan", Boolean(s.done)),
      }),
    );
  }

  if (a?.daily && a.started) {
    const s = a.daily.session;
    const jobs = fold("daily", Boolean(s.done));
    // The job may ask for longer than the routine takes. The rest is their own time with the ball.
    const extra = Math.max(0, ...jobs.map((j) => minutesIn(j.title))) - s.minutes;
    parts.push({
      kind: "daily", title: s.title, minutes: s.minutes + Math.max(0, extra), sessionKey: s.key, jobs,
      done: Boolean(s.done) || (jobs.length > 0 && jobs.every((j) => j.done)),
      blocks: extra > 0 ? [...s.blocks, { title: s.title, items: [{ name: "Free play", dose: `${extra} min`, cue: "Your favorite moves, or make up a new one.", kind: "game" }] }] : s.blocks,
    });
  }

  // Next to a workout the jobs are its strong finish. On their own, each one is a part.
  const together = parts.length > 0;
  for (const group of together ? (open.length ? [open] : []) : open.map((j) => [j])) {
    const title = together ? "Strong finish" : group[0].title;
    parts.push({
      kind: "jobs", title, minutes: Math.ceil(group.reduce((n, j) => n + (minutesIn(j.title) || (/\bmiles?\b/i.test(j.title) ? 12 : 2.5)), 0)),
      done: group.every((j) => j.done), blocks: [{ title: together ? title : "Everyday moves", items: group.map((j) => jobMove(j.title)) }],
      jobs: group.map(({ id, title: t, done }) => ({ id, title: t, done })),
    });
  }
  if (!parts.length) return null;

  let b = 0;
  const full = parts.map((p): TodayPart => {
    const keys = p.blocks.flatMap((x) => { const at = b++; return x.items.map((_, i) => `${at}.${i}`); });
    return { ...p, keys, jobs: p.kind === "jobs" ? p.jobs.map((j, i) => ({ ...j, key: keys[i] })) : p.jobs };
  });
  const title = parts.find((p) => p.kind === "plan") ? (planned!.done && a!.doneToday[0] ? a!.doneToday[0].title : planned!.session.title) : "Everyday moves";
  const minutes = full.reduce((n, p) => n + p.minutes, 0);
  const blocks = full.flatMap((p) => p.blocks);
  const tested = new Set(full.filter((p) => !p.done).flatMap((p) => p.blocks.flatMap((x) => x.items.map((i) => i.test))));
  return {
    title,
    minutes,
    parts: full,
    done: full.every((p) => p.done),
    doneKeys: full.flatMap((p) => (p.done ? p.keys : p.jobs.flatMap((j) => (j.done && j.key ? [j.key] : [])))),
    session: { key: "today", day: "Today", title, focus: "", minutes, blocks, swap: planned && !planned.done ? planned.session.swap : undefined },
    metrics: a ? a.program.metrics.filter((m) => tested.has(m.key)) : [],
  };
}
