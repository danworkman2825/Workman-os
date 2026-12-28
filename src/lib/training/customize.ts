import type { TrainingLog, TrainingPlan } from "./store";
import type { Program, Session } from "./types";
import type { Workout } from "./workouts";

/** The part of a plan session's key that stays the same every week: "a", "bt", or "daily". */
export function slotOf(program: Program, key: string): { slot: string; week: number | null } | null {
  if (key.startsWith(`${program.key}-daily-`)) return { slot: "daily", week: null };
  const m = key.startsWith(`${program.key}-w`) ? key.slice(program.key.length + 2).match(/^(\d+)-(.+)$/) : null;
  return m ? { slot: m[2], week: Number(m[1]) } : null;
}

/** A parent-built workout's key for one week. The day is 7 when it can be done any day. */
export const ownKey = (id: string, week: number, dow: number) => `own-${id}-w${week}-d${dow}`;
export const ownIdOf = (key: string) => key.match(/^own-(.+)-w\d+-d\d$/)?.[1] ?? null;

const monFirst = (d: number) => (d + 6) % 7;
export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Which of the parents' versions applies to a plan workout that week. The latest edit wins. */
export function versionFor(workouts: Workout[], personId: string, programKey: string, slot: string, week: number): Workout | null {
  return (
    workouts
      .filter((w) => w.personId === personId && !w.archived && w.slot === slot && w.programKey === programKey && w.fromWeek! <= week && (w.toWeek === null || w.toWeek >= week))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null
  );
}

function dateIn(startedOn: string, week: number, dow: number) {
  const d = new Date(`${startedOn}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (week - 1) * 7 + monFirst(dow));
  return d.toISOString().slice(0, 10);
}

/** The 12-week plan with the parents' changes and their own workouts folded in, day by day. */
export function customize(program: Program, plan: TrainingPlan, workouts: Workout[], logs: TrainingLog[]): Program {
  const logged = new Set(logs.map((l) => l.sessionKey));
  const mine = workouts.filter((w) => w.personId === plan.personId);
  const own = mine.filter((w) => !w.slot);
  const planned = [...plan.days].sort((a, b) => monFirst(a) - monFirst(b));

  const version = <S extends Omit<Session, "key">>(s: S, slot: string, week: number): S => {
    const v = versionFor(mine, plan.personId, program.key, slot, week);
    return v ? { ...s, title: v.title, focus: v.focus, minutes: v.minutes, blocks: v.blocks, edited: true } : s;
  };

  return {
    ...program,
    daily: program.daily && ((n) => version(program.daily!(n), "daily", n)),
    weeks: program.weeks.map((week) => {
      const main = week.sessions.filter((s) => !s.optional);
      const sessions: Session[] = week.sessions.map((s) => {
        const i = main.indexOf(s);
        // The plan's workouts sit on the days the parents picked, in order.
        const label = DOW.indexOf(s.day.slice(0, 3));
        const dow = i < 0 ? undefined : main.length === planned.length ? planned[i] : label >= 0 ? label : undefined;
        return { ...version(s, slotOf(program, s.key)?.slot ?? "", week.n), dow, ...(dow !== undefined ? { day: DOW[dow] } : {}) };
      });
      for (const w of own) {
        for (const dow of w.days.length ? w.days : [7]) {
          const key = ownKey(w.id, week.n, dow);
          const live = !w.archived && dateIn(plan.startedOn, week.n, dow === 7 ? 0 : dow) >= w.startOn;
          if (!live && !logged.has(key)) continue;
          sessions.push({
            key, title: w.title, focus: w.focus, minutes: w.minutes, blocks: w.blocks, own: true,
            ...(dow === 7 ? { day: "Any day", optional: true } : { day: DOW[dow], dow }),
          });
        }
      }
      sessions.sort((a, b) => monFirst(a.dow ?? 7.5) - monFirst(b.dow ?? 7.5) || 0);
      return { ...week, sessions };
    }),
  };
}
