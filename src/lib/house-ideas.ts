import type { Part } from "./types";

/** Starter ideas a parent can tap instead of typing. Nothing here is added by itself. */
export const JOB_IDEAS: { title: string; part: Part }[] = [
  { title: "Wipe kitchen counters", part: "evening" },
  { title: "Sweep the kitchen", part: "evening" },
  { title: "Set the table", part: "evening" },
  { title: "Clear the table", part: "evening" },
  { title: "Vacuum the living room", part: "weekly" },
  { title: "Fold the laundry", part: "weekly" },
  { title: "Water the plants", part: "weekly" },
  { title: "Bring in the mail", part: "afternoon" },
  { title: "Dust the shelves", part: "weekly" },
];

export type Season = "winter" | "spring" | "summer" | "fall";
export const SEASON_LABEL: Record<Season, string> = { winter: "Winter", spring: "Spring", summer: "Summer", fall: "Fall" };
export type GigIdea = { title: string; where: "inside" | "outside"; season?: Season };

/** No prices on purpose: what a gig pays is always the parent's call. */
export const GIG_IDEAS: GigIdea[] = [
  { title: "Shovel a neighbor's walk", where: "outside", season: "winter" },
  { title: "Clear snow off the cars", where: "outside", season: "winter" },
  { title: "Pack up the holiday decorations", where: "inside", season: "winter" },
  { title: "Get the flower beds ready", where: "outside", season: "spring" },
  { title: "Wash the patio furniture", where: "outside", season: "spring" },
  { title: "Pull weeds for 30 minutes", where: "outside", season: "summer" },
  { title: "Wash the car", where: "outside", season: "summer" },
  { title: "Rake the leaves", where: "outside", season: "fall" },
  { title: "Bag the yard clippings", where: "outside", season: "fall" },
  { title: "Vacuum the car", where: "outside" },
  { title: "Sweep the garage", where: "outside" },
  { title: "Wash the trash cans", where: "outside" },
  { title: "Wipe out the fridge", where: "inside" },
  { title: "Clean out one closet", where: "inside" },
  { title: "Fold and put away towels", where: "inside" },
  { title: "Dust the blinds", where: "inside" },
  { title: "Wash the windows", where: "inside" },
  { title: "Organize the pantry", where: "inside" },
  { title: "Clean the microwave", where: "inside" },
  { title: "Wipe down doors and handles", where: "inside" },
  { title: "Cook dinner for the family", where: "inside" },
  { title: "Sort toys to give away", where: "inside" },
];

export function seasonOf(iso: string): Season {
  const m = Number(iso.slice(5, 7));
  return m === 12 || m < 3 ? "winter" : m < 6 ? "spring" : m < 9 ? "summer" : "fall";
}
