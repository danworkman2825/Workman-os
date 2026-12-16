import type { Person } from "../types";
import { GRANDPARENTS } from "./types";

/**
 * One color per person, calendar only. Deep enough to read on white and on black,
 * so the rest of the app stays black, white and volt.
 */
const BY_SLUG: Record<string, string> = {
  dad: "#2563EB", // blue
  mom: "#DB2777", // pink
  leo: "#EA580C", // orange
  rocky: "#16A34A", // green
  goldie: "#D4A106", // gold
  rome: "#0891B2", // teal
  [GRANDPARENTS]: "#7C3AED", // violet
};
const SPARE = ["#9333EA", "#B45309", "#0F766E", "#BE123C", "#4D7C0F"];
/** Gold needs dark text; the rest take white. */
const DARK_TEXT = new Set(["#D4A106"]);

export function colorFor(id: string, people: Pick<Person, "id" | "slug">[]): string {
  if (id === GRANDPARENTS) return BY_SLUG[GRANDPARENTS];
  const p = people.find((x) => x.id === id);
  if (p && BY_SLUG[p.slug]) return BY_SLUG[p.slug];
  const i = Math.max(0, people.findIndex((x) => x.id === id));
  return SPARE[i % SPARE.length];
}

export function inkOn(color: string): string {
  return DARK_TEXT.has(color) ? "#111214" : "#FFFFFF";
}

/** Edge color for an event: its first person, or ink for the whole family. */
export function edgeFor(ids: string[], people: Pick<Person, "id" | "slug">[]): string {
  return ids.length ? colorFor(ids[0], people) : "var(--wos-ink)";
}

/** A striped edge when an event is for several people. */
export function edgeStyle(ids: string[], people: Pick<Person, "id" | "slug">[]): React.CSSProperties {
  if (ids.length <= 1) return { background: edgeFor(ids, people) };
  const cs = ids.slice(0, 4).map((id) => colorFor(id, people));
  const step = 100 / cs.length;
  return { background: `linear-gradient(to bottom, ${cs.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(", ")})` };
}
