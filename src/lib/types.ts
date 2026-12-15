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
