import "server-only";
import { hourNow, todayISO } from "./dates";
import { store } from "./store";
import type { Part, PersonDay } from "./types";

export function currentPart(): Part {
  return hourNow() < 12 ? "morning" : "evening";
}

export async function getDays(): Promise<PersonDay[]> {
  const [people, resp, done, moods] = await Promise.all([
    store.people(),
    store.responsibilities(),
    store.doneIds(),
    store.moods(todayISO()),
  ]);
  return people.map((person) => {
    const items = resp
      .filter((r) => r.personId === person.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => ({ ...r, done: done.has(r.id) }));
    const daily = items.filter((i) => i.part !== "weekly");
    return {
      person,
      items,
      done: daily.filter((i) => i.done).length,
      total: daily.length,
      mood: moods.get(person.id) ?? null,
    };
  });
}

export async function getDay(slug: string): Promise<PersonDay | null> {
  return (await getDays()).find((d) => d.person.slug === slug) ?? null;
}
