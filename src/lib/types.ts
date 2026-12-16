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
  weekday: number | null;
  sortOrder: number;
};

export type DayItem = Responsibility & { done: boolean };

export type PersonDay = {
  person: Person;
  items: DayItem[];
  done: number;
  total: number;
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
  weekly: "This week",
};

export type Bucket = "spend" | "save" | "tithing";
export type Money = Record<Bucket, number>; // cents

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
};

export type FamilyEvent = { id: string; title: string; detail: string | null; startsAt: string };
export type WeeklyNote = { heading: string; body: string | null };

/** Per pillar this week: jobs done vs. jobs due so far. */
export type PillarWeek = Record<Pillar, { done: number; due: number }>;

export const PILLAR_LETTER: Record<Pillar, string> = { mind: "M", vitality: "V", soul: "S", character: "C", legacy: "L" };

export function dollars(cents: number) {
  const d = cents / 100;
  return `$${Number.isInteger(d) ? d.toLocaleString("en-US") : d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
