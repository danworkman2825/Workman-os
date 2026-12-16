import type { Person } from "../types";
import { GRANDPARENTS } from "./types";

/** Who an event is for, read from its title: "Rocky to soccer" → Rocky. */
export function peopleInText(text: string, people: Pick<Person, "id" | "slug" | "displayName">[]): string[] {
  const out: string[] = [];
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  for (const p of people) {
    const names = new Set([p.displayName.toLowerCase(), p.slug.toLowerCase()]);
    for (const n of names) if (n && (t.includes(` ${n} `) || t.includes(` ${n}s `) || t.includes(` ${n} s `))) { out.push(p.id); break; }
  }
  if (/\b(grandma|grandpa|grandparents|nana|papa|grammy|gramps)\b/.test(t)) out.push(GRANDPARENTS);
  return out;
}

export function initialsFor(id: string, people: Pick<Person, "id" | "initials">[]): string {
  if (id === GRANDPARENTS) return "GP";
  return people.find((p) => p.id === id)?.initials ?? "?";
}

export function nameFor(id: string, people: Pick<Person, "id" | "displayName">[]): string {
  if (id === GRANDPARENTS) return "Grandparents";
  return people.find((p) => p.id === id)?.displayName ?? "Someone";
}
