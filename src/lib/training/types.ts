import type { Pillar } from "@/lib/types";

/** What kind of work an item is. Drives the small tag in the session player. */
export type Kind = "warmup" | "sprint" | "jump" | "plyo" | "lift" | "skill" | "core" | "mobility" | "game" | "conditioning";

export type Item = {
  name: string;
  /** Sets x reps, distance, or time, written the way a coach says it: "4 x 20m", "3 x 30s". */
  dose: string;
  /** One coaching cue. Short enough to read mid-set. */
  cue?: string;
  kind: Kind;
  /** Seconds of rest between reps or sets. Shows a rest timer when set. */
  rest?: number;
  /** Ask for a result when the session ends. */
  test?: string;
  /** What the helping parent does, for drills that need a feeder or catcher. */
  parent?: string;
};

export type Block = { title: string; note?: string; items: Item[] };

export type Session = {
  key: string;
  /** Day label inside the week, e.g. "A", "Speed". */
  day: string;
  title: string;
  focus: string;
  minutes: number;
  blocks: Block[];
  /** What to do instead when it's snowing or there's no space. */
  swap?: string;
  /** Extra session: shows on the week but never counts against it. */
  optional?: boolean;
  /** Weekday it sits on, 0=Sun..6=Sat. Filled in from the kid's plan. */
  dow?: number;
  /** A workout Mom or Dad built. */
  own?: boolean;
  /** From the plan, but changed by Mom or Dad. */
  edited?: boolean;
  /** From the plan, but taken out by Mom or Dad. Only seen when it was already done. */
  removed?: boolean;
};

export type Week = {
  n: number;
  phase: string;
  theme: string;
  /** Lighter week: less volume, same quality. */
  easy?: boolean;
  sessions: Session[];
};

export type Metric = {
  key: string;
  label: string;
  unit: "s" | "in" | "ft" | "reps" | "count";
  /** For a sprint time, lower is better. */
  lowerIsBetter?: boolean;
  how: string;
};

export type Phase = { name: string; weeks: string; goal: string };

export type Program = {
  key: string;
  /** slug of the person it was written for */
  athlete: string;
  title: string;
  sport: string;
  pillar: Pillar;
  /** Kid-facing one liner. */
  tagline: string;
  /** Parent-facing summary of what the program does and why. */
  summary: string;
  principles: string[];
  phases: Phase[];
  /** The "season" this builds toward, for a countdown. */
  target?: { label: string; date: string };
  metrics: Metric[];
  /** Effort scale: kids use 1-5 words, Leo uses RPE 1-10. */
  effortScale: "kid" | "rpe";
  /** Levels for the little kids' screens: name per week band. */
  levels?: { name: string; fromWeek: number }[];
  weeks: Week[];
  /** Little kids: one move fills the screen at a time, video first, no lists to read. */
  followAlong?: boolean;
  /** Works like the parents' Gym: Today, Log and Plan, with every set logged. */
  gymStyle?: boolean;
  /** A short routine done every day (e.g. soccer touches). Content by program week. Logged once per day. */
  daily?: (week: number) => Omit<Session, "key">;
  /** Fitness jobs that are the same work as the plan's workouts or the daily routine. Logging one checks off the job. */
  covers?: { plan?: RegExp; daily?: RegExp };
};
