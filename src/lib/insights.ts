import "server-only";
import { currentPart } from "./board";
import { todayISO, weekStartISO } from "./dates";
import { family } from "./family";
import { dueOn, isOnceAWeek } from "./jobs";
import { store } from "./store";
import { PILLARS, type DayItem, type PillarWeek, type Responsibility } from "./types";

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Completions since a date, including today's (demo mode keeps only today's). */
async function history(since: string) {
  const [rows, today] = await Promise.all([family.completionsSince(since), store.doneIds()]);
  const set = new Set(rows.map((r) => `${r.responsibilityId}|${r.onDate}`));
  const t = todayISO();
  for (const id of today) set.add(`${id}|${t}`);
  return set;
}

export async function pillarWeek(respIn: Responsibility[] | Promise<Responsibility[]>): Promise<PillarWeek> {
  const start = weekStartISO();
  const today = todayISO();
  // Workouts load in the same round as the jobs; they're matched to people with jobs below.
  const workoutsP = (async () => {
    const { gym } = await import("./gym/data");
    return gym.sessions(null, start);
  })();
  workoutsP.catch(() => {});
  const [resp, done] = await Promise.all([respIn, history(start)]);
  const days: string[] = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);
  const out = Object.fromEntries(PILLARS.map((p) => [p, { done: 0, due: 0 }])) as PillarWeek;
  for (const r of resp) {
    if (isOnceAWeek(r)) {
      out[r.pillar].due += 1;
      if (done.has(`${r.id}|${start}`)) out[r.pillar].done += 1;
    } else {
      for (const d of days) {
        if (!dueOn(r, d)) continue;
        out[r.pillar].due += 1;
        if (done.has(`${r.id}|${d}`)) out[r.pillar].done += 1;
      }
    }
  }
  // Finished workouts in the gym app count toward Vitality.
  try {
    const people = new Set(resp.map((r) => r.personId));
    const done = (await workoutsP).filter((x) => x.status === "done" && (people.size === 0 || people.has(x.personId))).length;
    out.vitality.done += done;
    out.vitality.due += done;
  } catch {
    // gym tables not there yet
  }
  return out;
}

/** Days in a row with every job due that day done. Days with nothing due are skipped. Today counts once it's finished. */
export async function streaks(respIn: Responsibility[] | Promise<Responsibility[]>): Promise<Map<string, number>> {
  const today = todayISO();
  const [resp, done] = await Promise.all([respIn, history(addDays(today, -60))]);
  const byPerson = new Map<string, Responsibility[]>();
  for (const r of resp) if (!isOnceAWeek(r)) byPerson.set(r.personId, [...(byPerson.get(r.personId) ?? []), r]);
  const out = new Map<string, number>();
  for (const [pid, list] of byPerson) {
    const due = (d: string) => list.filter((r) => dueOn(r, d));
    const full = (jobs: Responsibility[], d: string) => jobs.every((r) => done.has(`${r.id}|${d}`));
    const now = due(today);
    let n = now.length && full(now, today) && (await homeworkOk(pid, today)) && (await workoutOk(pid)) ? 1 : 0;
    for (let i = 1; i <= 60; i++) {
      const d = addDays(today, -i);
      const jobs = due(d);
      if (!jobs.length) continue;
      if (!full(jobs, d)) break;
      n++;
    }
    out.set(pid, n);
  }
  return out;
}

/** Today's homework, for school-age kids on school days. Earlier days count by their jobs alone. */
async function homeworkOk(personId: string, today: string) {
  const { hasHomework, homework, homeworkDone, homeworkReady, isSchoolDay } = await import("./homework");
  const { store } = await import("./store");
  const p = (await store.people()).find((x) => x.id === personId);
  if (!p || !hasHomework(p) || !isSchoolDay() || !(await homeworkReady())) return true;
  const [items, days] = await Promise.all([homework.items(today), homework.days(today)]);
  return homeworkDone(personId, items, days, today);
}

/** Today's planned workout, on workout days. Earlier days count by their jobs alone. */
async function workoutOk(personId: string) {
  const { athleteFor } = await import("./training/load");
  const { workoutToday } = await import("./training/engine");
  return workoutToday(await athleteFor(personId))?.done ?? true;
}

/** Gigs open up once the jobs due so far today are done. */
export function clearToEarn(items: DayItem[]) {
  const part = currentPart();
  const due = items.filter((i) => i.part === "morning" || (part === "evening" && !isOnceAWeek(i)));
  return due.every((i) => i.done);
}
