import { EXERCISES, exercise, type Measure } from "@/lib/gym/library";
import { defaultProfile, type PlanItem } from "@/lib/gym/program";
import { bySession, suggest, type GymSession, type SessionItem, type SetRow } from "@/lib/gym/progress";
import { moveKey, secondsOf, setsOf } from "./moves";
import type { Item, Session } from "./types";

/** Turns a workout from a kid's training plan into the set-by-set session the parents' Gym uses. */

const LIBRARY = new Map(EXERCISES.map((e) => [e.name.toLowerCase(), e]));
/** Lifts done with your own weight, so the weight box means "added". */
const BODYWEIGHT = /push-?ups?\b|pull-?ups?\b|chin-?ups?\b|\bdips?\b|nordic|\bband(ed)?\b|bodyweight|single-leg calf|copenhagen|crunch|sit-?ups?\b/i;

/** "Push-ups + pull-ups, 3 x 12 + 3 x 6" is two exercises, each with its own sets to log. */
function split(i: Item): Item[] {
  if (i.test || (i.kind !== "lift" && i.kind !== "core")) return [i];
  const names = i.name.split(/\s+\+\s+/);
  if (names.length !== 2) return [i];
  const doses = i.dose.split(/\s+\+\s+/);
  if (doses.length > 2) return [i];
  const shared = i.dose.replace(/\s+each$/i, "");
  return names.map((n, x) => ({ ...i, name: n[0].toUpperCase() + n.slice(1), dose: doses.length === 2 ? doses[x] : shared }));
}

function toItem(i: Item): Omit<SessionItem, "block" | "note"> {
  const secs = secondsOf(i.dose);
  const reps = i.dose.match(/^\d+\s*x\s*(\d+)(?:\s*-\s*(\d+))?(?!\d|\s*(?:m|s|sec|secs|min|mins)\b)/i);
  const meters = Number(i.dose.match(/(\d+)\s*m\b/i)?.[1] ?? 0);
  const once = i.kind === "warmup" || i.kind === "mobility";
  const base = { sets: once ? 1 : setsOf(i.dose), rest: once ? 0 : i.rest ?? 0, perSide: /\beach\b|per side/i.test(i.dose) || undefined };
  const typed = (m: Measure) => `${m}:${i.name}`;

  if ((i.kind === "lift" || i.kind === "core") && !i.test) {
    if (secs) return { ...base, key: i.name.toLowerCase() === "plank" ? "plank" : typed("time"), seconds: secs, dose: i.dose };
    if (reps) {
      const hit = LIBRARY.get(i.name.split(",")[0].toLowerCase());
      const known = hit && (hit.measure === "load" || hit.measure === "body") ? hit : null;
      if (known || i.kind === "lift") {
        const rpe = Number(i.dose.match(/RPE (\d+)/i)?.[1] ?? 0);
        return {
          ...base,
          key: known?.key ?? typed(BODYWEIGHT.test(i.name) ? "body" : "load"),
          name: known && known.name.toLowerCase() !== i.name.toLowerCase() ? i.name : undefined,
          reps: Number(reps[1]), repsTop: reps[2] ? Number(reps[2]) : undefined, rpe: rpe || undefined,
        };
      }
    }
  }
  if (i.kind === "conditioning" && meters >= 60) return { ...base, key: typed("distance"), meters, dose: i.dose };
  if (i.kind === "conditioning" && secs) return { ...base, key: typed("time"), seconds: secs, dose: i.dose };
  // Sprints, jumps, warm-ups and stretches: a tap per set is all anyone wants to do between reps.
  return { ...base, key: typed("check"), dose: i.dose, perSide: undefined };
}

/** The exercises for a workout with today's target weights, worked out from what was lifted last time. */
export function gymItems(session: Pick<Session, "blocks">, history: SetRow[], easy = false): SessionItem[] {
  const profile = defaultProfile("", "m", "2026-01-05");
  return session.blocks.flatMap((b) =>
    b.items.flatMap((raw, n) =>
      split(raw).map((i, part): SessionItem => {
        const item = toItem(i);
        const lifted = ["load", "body"].includes(exercise(item.key).measure);
        let target: { weight?: number; why?: string } = lifted ? suggest(item as PlanItem, profile, history) : {};
        if (easy && target.weight) {
          const last = bySession(history.filter((r) => r.exerciseKey === item.key))[0];
          target = { weight: Math.max(...last.map((r) => r.weight ?? 0)), why: "Lighter week: same weight, fewer sets" };
        }
        const notes = [n === 0 && part === 0 ? b.note : null, part === 0 ? i.cue : null, i.test ? "Write down your best. You'll add it when you finish." : null];
        return { ...item, block: b.title, note: notes.filter(Boolean).join(" ") || undefined, move: moveKey(raw.name), ...target };
      }),
    ),
  );
}

/** Which workout on the plan a gym session is. One they made up gets its own key. */
export const planKeyOf = (s: Pick<GymSession, "id" | "planKey" | "onDate">) =>
  s.planKey ?? `mine-${s.onDate}-${s.id.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-8)}`;
