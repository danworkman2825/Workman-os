export const PILLARS = ["mind", "vitality", "soul", "character", "legacy"] as const;
export type Pillar = (typeof PILLARS)[number];
export type Role = "parent" | "teen" | "kid" | "little" | "guest" | "kitchen";
export type Part = "morning" | "afternoon" | "evening" | "weekly";
export const MOODS = ["rough", "meh", "okay", "good", "great"] as const;
export type Mood = (typeof MOODS)[number];

export type Person = {
  id: string;
  slug: string;
  displayName: string;
  initials: string;
  role: Role;
  hasPin: boolean;
};

export type Responsibility = {
  id: string;
  personId: string;
  title: string;
  pillar: Pillar;
  part: Part;
  /** Weekdays it's due (0=Sun..6=Sat). Null = every day, or once a week for part "weekly". See lib/jobs.ts. */
  days: number[] | null;
  /** The first day it counts with its current kid and days, so an edit never breaks a streak. */
  since: string | null;
  sortOrder: number;
  /** Shared work around the house. These come up on Draft day; everything else stays with its kid. */
  house: boolean;
  /** Checked off on the kid's training page instead of the daily list. Still part of finishing the day. */
  fitness: boolean;
};

export type RemovedJob = Responsibility & { removedAt: string | null };

export type DayItem = Responsibility & { done: boolean };

export type PersonDay = {
  person: Person;
  /** What's on the list today: jobs due today, plus once-a-week ones. */
  items: DayItem[];
  done: number;
  total: number;
  /** Has any job set up, even if none are due today. */
  hasJobs: boolean;
  mood: Mood | null;
};

export const PILLAR_LABEL: Record<Pillar, string> = {
  mind: "Mind",
  vitality: "Vitality",
  soul: "Soul",
  character: "Character",
  legacy: "Legacy",
};

export const PART_LABEL: Record<Part, string> = {
  morning: "Morning",
  afternoon: "After school",
  evening: "Evening",
  weekly: "Any time",
};

/** Every dollar a kid earns: 10% tithing off the top, the rest into three jars. */
export type Bucket = "tithing" | "fun" | "save" | "stuff";
export type Money = Record<Bucket, number>; // cents
export const JARS = ["fun", "save", "stuff"] as const;
export const JAR_LABEL: Record<Bucket, string> = { tithing: "Tithing", fun: "Fun", save: "Save", stuff: "My Stuff" };
export const JAR_NOTE: Record<Bucket, string> = {
  tithing: "Paid to the Lord first",
  fun: "Yours to spend",
  save: "Stays put. Grows.",
  stuff: "Your sports, gear and extras. Mom and Dad match it.",
};
/** Percent of each dollar per jar, plus the parents' match on My Stuff (percent of what goes in). */
export type Split = Record<Bucket, number> & { match: number };
export function defaultSplit(role: Role): Split {
  return role === "teen" ? { tithing: 10, fun: 20, save: 30, stuff: 40, match: 50 } : { tithing: 10, fun: 30, save: 30, stuff: 30, match: 100 };
}

export type Goal = {
  id: string;
  personId: string | null; // null = shared family goal
  title: string;
  detail: string | null;
  pillar: Pillar | null;
  targetCents: number | null;
  savedCents: number;
  targetCount: number | null;
  bestCount: number | null;
  dueOn: string | null;
  /** Points goals: every job checked off counts 1 point from startedOn. The family goal counts everyone's. */
  targetPoints: number | null;
  reward: string | null;
  /** Points a parent put in by hand: a head start or a bonus. */
  bonusPoints: number;
  startedOn: string | null;
  reachedAt: string | null;
};

export type GigStatus = "open" | "claimed" | "done" | "paid";
export type Gig = {
  id: string;
  title: string;
  payCents: number;
  pillar: Pillar;
  forPerson: string | null;
  goalId: string | null;
  dueLabel: string | null;
  status: GigStatus;
  claimedBy: string | null;
  /** Opens again by itself after it's paid. */
  repeats?: boolean;
};

export type FamilyEvent = { id: string; title: string; detail: string | null; startsAt: string };
export type WeeklyNote = { heading: string; body: string | null };

/** Per pillar this week: jobs done vs. jobs due so far. */
export type PillarWeek = Record<Pillar, { done: number; due: number }>;

export const PILLAR_LETTER: Record<Pillar, string> = { mind: "M", vitality: "V", soul: "S", character: "C", legacy: "L" };

/** What a gig pays, in words: "$10", "15 pts" or "$10 + 5 pts". */
export function gigPay(cents: number, points = 0) {
  return [cents > 0 ? dollars(cents) : null, points > 0 ? `${points} pts` : null].filter(Boolean).join(" + ") || "$0";
}

export function dollars(cents: number) {
  const d = cents / 100;
  return `$${Number.isInteger(d) ? d.toLocaleString("en-US") : d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
