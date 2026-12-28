// Progression, PRs and plate math. Pure functions, shared by server and client.
import { exercise, RACE, SIM_SEGMENTS } from "./library";
import { dayPlan, fmtPace, type DayPlan, type MainLift, type PlanItem, type Profile } from "./program";

export type SetRow = {
  sessionId: string;
  exerciseKey: string;
  exOrder: number;
  setNo: number;
  weight: number | null;
  reps: number | null;
  meters: number | null;
  seconds: number | null;
  rpe: number | null;
  isPr: boolean;
  loggedAt: string;
  onDate: string;
};

/** One exercise in a session, with targets frozen when the session started. */
export type SessionItem = {
  key: string;
  block: string;
  sets: number;
  reps?: number;
  repsTop?: number;
  weight?: number; // lb target
  meters?: number;
  seconds?: number;
  pace?: number;
  rpe?: number;
  rest: number;
  perSide?: boolean;
  note?: string;
  why?: string; // where the target weight came from
  name?: string; // what the plan calls it, when that differs from the exercise library
  dose?: string; // the plan's own words for the target ("6 x 10m"), when it isn't sets x reps
  move?: string; // the plan's move this came from, to find its video
  hidden?: boolean; // skipped mid-session (kept so set numbering stays stable)
};

export type GymSession = {
  id: string;
  personId: string;
  onDate: string;
  planKey: string | null;
  title: string;
  kind: "strength" | "engine" | "hybrid" | "sim" | "recover" | "own";
  status: "active" | "done";
  items: SessionItem[];
  startedAt: string;
  finishedAt: string | null;
  feel: number | null;
  notes: string | null;
};

export const round5 = (x: number) => Math.round(x / 5) * 5;

/** Estimated 1-rep max (Epley). Only trusted up to 12 reps. */
export function e1rm(weight: number | null, reps: number | null) {
  if (!weight || !reps || reps > 12) return 0;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/** Best estimated max for an exercise across rows. */
export function bestE1rm(rows: SetRow[]) {
  return rows.reduce((m, r) => Math.max(m, e1rm(r.weight, r.reps)), 0);
}

/** Group a person's history into sessions for one exercise, newest first. */
export function bySession(rows: SetRow[]) {
  const m = new Map<string, SetRow[]>();
  for (const r of [...rows].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))) {
    const list = m.get(r.sessionId) ?? [];
    list.push(r);
    m.set(r.sessionId, list);
  }
  return [...m.values()].map((sets) => sets.sort((a, b) => a.setNo - b.setNo));
}

/** Target load for a planned item, from the training max, the last session, or the fixed station weight. */
export function suggest(item: PlanItem, profile: Profile, history: SetRow[]): { weight?: number; why?: string } {
  if (item.weightLb) return { weight: item.weightLb, why: "Race standard" };
  const ex = exercise(item.key);
  if (ex.measure !== "load" && ex.measure !== "body") return {};
  const mine = history.filter((r) => r.exerciseKey === item.key);
  if (item.main && item.pct) {
    const tm = profile.tm[item.main as MainLift];
    if (tm) return { weight: round5(tm * item.pct), why: `${Math.round(item.pct * 100)}% of your ${tm} training max` };
    const recent = bestE1rm(mine.slice(0, 40));
    if (recent) {
      const est = round5(recent * 0.9);
      return { weight: round5(est * item.pct), why: `${Math.round(item.pct * 100)}% of ${est} (90% of your best estimated max)` };
    }
    return { why: `First time: work up to a weight that feels like RPE ${item.rpe ?? 7}` };
  }
  const last = bySession(mine)[0];
  if (!last || !last[0]?.weight) {
    return ex.measure === "load" ? { why: `Pick a weight you could do for ${(item.repsTop ?? item.reps ?? 8) + 2}` } : {};
  }
  const top = item.repsTop ?? item.reps ?? 0;
  const w = Math.max(...last.map((r) => r.weight ?? 0));
  const allTop = last.length >= item.sets && last.every((r) => (r.reps ?? 0) >= top);
  if (allTop && top) {
    const step = ex.upper ? 5 : 10;
    return { weight: w + step, why: `Every set hit ${top} last time, so +${step}` };
  }
  return { weight: w, why: `Same as last time. Chase ${top || "more"} reps on every set` };
}

/** Build the frozen item list for a planned day. */
export function itemsFor(plan: DayPlan, profile: Profile, history: SetRow[]): SessionItem[] {
  const out: SessionItem[] = [];
  for (const b of plan.blocks) {
    for (const it of b.items) {
      const s = suggest(it, profile, history);
      out.push({
        key: it.key,
        block: b.label,
        sets: it.sets,
        reps: it.reps,
        repsTop: it.repsTop,
        meters: it.meters,
        seconds: it.seconds,
        pace: it.pace,
        rpe: it.rpe,
        rest: it.rest ?? exercise(it.key).rest,
        perSide: it.perSide,
        note: [b.items[0] === it && b.note ? b.note : null, it.note].filter(Boolean).join(" ") || undefined,
        weight: s.weight,
        why: s.why,
      });
    }
  }
  return out;
}

/** Warm-up ramp for a barbell top weight. */
export function warmups(top: number, bar = 45) {
  if (top <= bar + 20) return [];
  const steps: [number, number][] = [[0, 10], [0.4, 5], [0.6, 3], [0.8, 2]];
  const out: { weight: number; reps: number }[] = [];
  for (const [pct, reps] of steps) {
    const w = pct === 0 ? bar : Math.max(bar, round5(top * pct));
    if (!out.length || w > out[out.length - 1].weight) out.push({ weight: w, reps });
  }
  return out;
}

/** Plates per side for a barbell weight. */
export function plates(total: number, bar = 45) {
  let side = (total - bar) / 2;
  if (side <= 0) return [] as number[];
  const out: number[] = [];
  for (const p of [45, 35, 25, 10, 5, 2.5]) {
    while (side >= p - 0.001) {
      out.push(p);
      side -= p;
    }
  }
  return out;
}

/** Is this set a personal record against everything before it? */
export function isPr(row: Pick<SetRow, "exerciseKey" | "weight" | "reps" | "meters" | "seconds">, before: SetRow[]) {
  const ex = exercise(row.exerciseKey);
  const prior = before.filter((r) => r.exerciseKey === row.exerciseKey);
  if (!prior.length) return false; // first time is a baseline, not a PR
  if (ex.measure === "load") {
    const v = e1rm(row.weight, row.reps);
    return v > 0 && v > bestE1rm(prior) + 0.01;
  }
  if (ex.measure === "distance" && row.meters && row.seconds) {
    const same = prior.filter((r) => r.meters === row.meters && r.seconds);
    return same.length > 0 && row.seconds < Math.min(...same.map((r) => r.seconds!));
  }
  if (ex.measure === "carry" && row.weight && row.meters) {
    const same = prior.filter((r) => (r.meters ?? 0) >= row.meters!);
    return same.length > 0 && row.weight > Math.max(...same.map((r) => r.weight ?? 0));
  }
  if (ex.measure === "body" && row.reps) {
    const plain = prior.filter((r) => !r.weight);
    return !row.weight && plain.length > 0 && row.reps > Math.max(...plain.map((r) => r.reps ?? 0));
  }
  return false;
}

export function fmtTime(s: number | null | undefined) {
  if (s == null) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

export function paceOf(meters: number | null, seconds: number | null) {
  if (!meters || !seconds) return "";
  return fmtPace((seconds / meters) * 1000);
}

export const itemName = (it: Pick<SessionItem, "key" | "name">) => it.name ?? exercise(it.key).name;

/** Readable target, e.g. "4 x 5 @ 225", "6 x 400 m @ 4:40/km", "4 x 25 m @ 335 lb". */
export function targetText(it: SessionItem) {
  const ex = exercise(it.key);
  const n = it.sets > 1 ? `${it.sets} x ` : "";
  const reps = it.repsTop && it.repsTop !== it.reps ? `${it.reps}-${it.repsTop}` : it.reps ? `${it.reps}` : "";
  const side = it.perSide ? "/side" : "";
  if (it.dose) return `${it.dose}${it.weight ? ` @ ${it.weight} lb` : ""}`;
  switch (ex.measure) {
    case "load":
    case "body":
      if (it.key === "wall_balls" && it.weight) return `${n}${reps} @ ${Math.round(it.weight / 2.20462)} kg ball`;
      return `${n}${reps}${side}${it.weight ? ` @ ${it.weight} lb` : ""}`.trim();
    case "distance":
      if (it.seconds && !it.meters) return `${Math.round(it.seconds / 60)} min${it.pace ? ` @ ${fmtPace(it.pace)}` : ""}`;
      return `${n}${it.meters ?? ""} m${it.pace ? ` @ ${fmtPace(it.pace)}` : ""}`;
    case "carry":
      return `${n}${it.meters ?? ""} m${it.weight ? ` @ ${it.weight} lb` : ""}`;
    case "time":
      return `${n}${fmtTime(it.seconds ?? 0)}`;
    case "check":
      return it.sets > 1 ? `${it.sets} sets` : "";
  }
}

/** Segments for a for-time session: run, station, run, station... */
export function simSegments(items: SessionItem[]) {
  const run = items.find((i) => i.key === "run");
  const stations = items.filter((i) => i.key !== "run");
  if (!run) return [];
  if (!stations.length) return SIM_SEGMENTS.map((s) => ({ ...s, weight: undefined as number | undefined }));
  return stations.flatMap((s, i) => [
    { key: "run", label: `Run ${i + 1}`, meters: run.meters, reps: undefined as number | undefined, weight: undefined as number | undefined },
    { key: s.key, label: exercise(s.key).name, meters: s.meters, reps: s.reps, weight: s.weight },
  ]);
}

export function isForTime(s: Pick<GymSession, "kind" | "items">) {
  return s.kind === "sim" && s.items.some((i) => i.key === "run");
}

export { RACE, dayPlan };
