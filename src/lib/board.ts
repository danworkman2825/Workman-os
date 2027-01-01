import "server-only";
import { hourNow, todayISO } from "./dates";
import { hasHomework, homework, homeworkDone, homeworkReady, isSchoolDay } from "./homework";
import { dueOn, isOnceAWeek } from "./jobs";
import { store } from "./store";
import { workoutToday } from "./training/engine";
import { athletes } from "./training/load";
import type { Part, PersonDay } from "./types";

export function currentPart(): Part {
  return hourNow() < 12 ? "morning" : "evening";
}

export async function getDays(): Promise<PersonDay[]> {
  const today = todayISO();
  const [people, resp, done, moods, hw, training] = await Promise.all([
    store.people(),
    store.responsibilities(),
    store.doneIds(),
    store.moods(today),
    homeworkToday(today),
    athletes(),
  ]);
  return people.map((person) => {
    const mine = resp.filter((r) => r.personId === person.id);
    const items = mine
      .filter((r) => dueOn(r, today))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => ({ ...r, done: done.has(r.id) }));
    // Homework is an evening job on school days, done when the list is clear or there's none today.
    if (hw && hasHomework(person))
      items.push({
        id: `hw:${person.id}`, personId: person.id, title: "Homework", pillar: "mind", part: "evening", days: null, since: null, sortOrder: -1, house: false, fitness: false, points: 1,
        done: homeworkDone(person.id, hw.items, hw.days, today),
      });
    // On a planned workout day the workout is part of the day too, next to the kid's fitness jobs.
    const workout = workoutToday(training.get(person.id));
    if (workout)
      items.push({
        id: `tr:${person.id}`, personId: person.id, title: workout.session.title, pillar: "vitality", part: "evening", days: null, since: null, sortOrder: 0, house: false, fitness: true, points: 1,
        done: workout.done,
      });
    const daily = items.filter((i) => !isOnceAWeek(i));
    return {
      person,
      items,
      done: daily.filter((i) => i.done).length,
      total: daily.length,
      hasJobs: mine.length > 0,
      mood: moods.get(person.id) ?? null,
    };
  });
}

async function homeworkToday(today: string) {
  if (!isSchoolDay() || !(await homeworkReady())) return null;
  const [items, days] = await Promise.all([homework.items(today), homework.days(today)]);
  return { items, days };
}

export async function getDay(slug: string): Promise<PersonDay | null> {
  return (await getDays()).find((d) => d.person.slug === slug) ?? null;
}
