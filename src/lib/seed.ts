import type { Part, Person, Pillar, Responsibility } from "./types";

// Mirrors supabase/migrations/0002_seed_workman.sql. Used when no Supabase project is configured.
export const SEED_PEOPLE: Person[] = [
  { id: "dad", slug: "dad", displayName: "Dad", initials: "D", role: "parent", hasPin: true },
  { id: "mom", slug: "mom", displayName: "Mom", initials: "M", role: "parent", hasPin: true },
  { id: "leo", slug: "leo", displayName: "Leo", initials: "L", role: "teen", hasPin: true },
  { id: "rocky", slug: "rocky", displayName: "Rocky", initials: "R", role: "kid", hasPin: true },
  { id: "goldie", slug: "goldie", displayName: "Goldie", initials: "G", role: "kid", hasPin: true },
  { id: "rome", slug: "rome", displayName: "Rome", initials: "Ro", role: "little", hasPin: false },
];

type Row = [string, string, Pillar, Part, number?];
const rows: Row[] = [
  ["rome", "Get dressed + toss pull-up", "character", "morning"],
  ["rome", "Feed Blue + Darla breakfast", "legacy", "morning"],
  ["rome", "Brush teeth", "vitality", "morning"],
  ["rome", "Tidy room and toys", "character", "evening"],
  ["rome", "10 pushups", "vitality", "evening"],
  ["rome", "10 squat jumps", "vitality", "evening"],
  ["goldie", "Make bed", "character", "morning"],
  ["goldie", "Unload top rack of dishwasher", "legacy", "morning"],
  ["goldie", "Brush teeth", "vitality", "morning"],
  ["goldie", "Tidy room", "character", "evening"],
  ["goldie", "Pick up living room", "legacy", "evening"],
  ["goldie", "20 min stretches + tumbling", "vitality", "evening"],
  ["goldie", "20 pushups", "vitality", "evening"],
  ["goldie", "20 squat jumps", "vitality", "evening"],
  ["goldie", "Read 20 minutes", "mind", "evening"],
  ["goldie", "Journal", "soul", "evening"],
  ["rocky", "Make bed", "character", "morning"],
  ["rocky", "Unload bottom rack of dishwasher", "legacy", "morning"],
  ["rocky", "Clear top of stairs", "legacy", "morning"],
  ["rocky", "Brush teeth", "vitality", "morning"],
  ["rocky", "Tidy room", "character", "evening"],
  ["rocky", "40 pushups", "vitality", "evening"],
  ["rocky", "40 squat jumps", "vitality", "evening"],
  ["rocky", "20 min soccer ball training", "vitality", "evening"],
  ["rocky", "Read 20 minutes", "mind", "evening"],
  ["rocky", "Journal", "soul", "evening"],
  ["leo", "Load dishwasher", "legacy", "morning"],
  ["leo", "Make money", "character", "morning"],
  ["leo", "Tidy room", "character", "evening"],
  ["leo", "Run 1+ mile", "vitality", "evening"],
  ["leo", "50 pushups", "vitality", "evening"],
  ["leo", "50 jump squats", "vitality", "evening"],
  ["leo", "Journal", "soul", "evening"],
  ["rocky", "Pick up poop in the yard", "legacy", "weekly", 6],
  ["leo", "Mow the lawn", "legacy", "weekly", 6],
  ["goldie", "Take garbages out", "legacy", "weekly", 1],
  ["rocky", "Clean bathroom mirrors, counter + sink", "legacy", "weekly", 6],
  ["goldie", "Clean toilets", "legacy", "weekly", 6],
  ["leo", "Clean basement bathroom", "legacy", "weekly", 6],
];

export const SEED_RESPONSIBILITIES: Responsibility[] = rows.map(([personId, title, pillar, part, weekday], i) => ({
  id: `r${i + 1}`,
  personId,
  title,
  pillar,
  part,
  days: weekday === undefined ? null : [weekday],
  since: null,
  sortOrder: i,
  house: pillar === "legacy",
  fitness: pillar === "vitality" && title !== "Brush teeth",
  points: 1,
}));

/** Demo PIN for everyone who has one, until Supabase is connected. */
export const DEMO_PIN = "1234";
