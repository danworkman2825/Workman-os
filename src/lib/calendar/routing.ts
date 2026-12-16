import type { Person } from "../types";
import type { CalSource } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "").replace(/\bs\b/g, "").replace(/\b(calendar|cal)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/**
 * A person's own Apple calendar: one named just for them ("Rocky", "Rocky's", "Rocky calendar").
 * Events tagged to only that person are filed there automatically, so they get that calendar's color on every iPhone.
 */
export function personalCalendars(sources: CalSource[], people: Pick<Person, "id" | "slug" | "displayName">[]) {
  const out = new Map<string, CalSource>();
  for (const s of sources) {
    if (s.kind !== "caldav" || !s.enabled) continue;
    const n = norm(s.name);
    const p = people.find((x) => n === norm(x.displayName) || n === norm(x.slug));
    if (p && !out.has(p.id)) out.set(p.id, s);
  }
  return out;
}

/** Where a new event goes when "Automatic" is picked. null = keep it in Workman only. */
export function autoTarget(tagged: string[], sources: CalSource[], people: Pick<Person, "id" | "slug" | "displayName">[]): CalSource | null {
  if (tagged.length === 1) {
    const own = personalCalendars(sources, people).get(tagged[0]);
    if (own) return own;
  }
  return sources.find((s) => s.isTarget && s.enabled && s.kind === "caldav") ?? null;
}
