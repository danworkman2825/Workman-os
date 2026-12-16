// The Workman Hybrid program: daily lifting plus Hyrox preparation, six days a week.
//
// How it's built (the short version a coach would give you):
// - Four main lifts, one per strength day, run in 4-week waves: three weeks that climb, one that backs off.
// - Accessories use double progression: hit the top of the rep range on every set, then add weight.
// - Running is polarised: one quality interval day, one long easy Zone 2 day, and compromised
//   running (run straight into a station) once a week, because that's what Hyrox actually tests.
// - Every Hyrox station is trained at least weekly, at race weight by the Build phase.
// - With a race date set, the plan counts down: Base, Build, Peak, then a two-week taper.
//   Without one, it rolls Base and Build blocks until you pick a race.
import { kgToLb, raceWeightsKg, RACE, type Division, type Sex } from "./library";

export type MainLift = "squat" | "bench" | "deadlift" | "press";
export const MAIN_LIFT_KEY: Record<MainLift, string> = { squat: "back_squat", bench: "bench_press", deadlift: "deadlift", press: "ohp" };
export const MAIN_LIFT_LABEL: Record<MainLift, string> = { squat: "Back squat", bench: "Bench press", deadlift: "Deadlift", press: "Strict press" };

export type Profile = {
  personId: string;
  sex: Sex;
  division: Division;
  startOn: string; // YYYY-MM-DD, week 1
  raceOn: string | null;
  raceName: string | null;
  fiveKs: number | null; // seconds
  tm: Partial<Record<MainLift, number>>; // lb
};

export type Phase = "base" | "build" | "peak" | "taper";
export const PHASE_LABEL: Record<Phase, string> = { base: "Base", build: "Build", peak: "Peak", taper: "Taper" };
export const PHASE_NOTE: Record<Phase, string> = {
  base: "Build the engine and the habits. Easy runs stay easy; lifts climb a little every week.",
  build: "Race weights on every station. Intervals get longer, lifts get heavier.",
  peak: "Race-specific. Run hard into stations, keep strength with less volume.",
  taper: "Volume drops, intensity stays. Sleep, eat, stay sharp.",
};

export type Kind = "strength" | "engine" | "hybrid" | "sim" | "recover";

export type PlanItem = {
  key: string;
  sets: number;
  reps?: number; // bottom of range, or exact
  repsTop?: number; // top of range (double progression)
  pct?: number; // % of training max for main lifts
  rpe?: number;
  meters?: number;
  seconds?: number; // time target (holds, Zone 2 duration)
  weightLb?: number; // fixed load (stations)
  pace?: number; // seconds per km
  perSide?: boolean;
  rest?: number;
  note?: string;
  main?: MainLift;
};

export type Block = { label: string; note?: string; items: PlanItem[] };

export type DayPlan = {
  key: string; // "w3-1" (week 3, Monday)
  dow: number; // 0 Sun .. 6 Sat
  title: string;
  focus: string;
  kind: Kind;
  minutes: number;
  partner?: boolean;
  blocks: Block[];
};

export type WeekInfo = {
  week: number;
  wave: 1 | 2 | 3 | 4;
  phase: Phase;
  deload: boolean;
  weeksToRace: number | null;
  raceWeek: boolean;
};

const DAY = 86400000;
const d = (iso: string) => new Date(`${iso}T12:00:00Z`).getTime();
export function mondayOf(iso: string) {
  const t = new Date(`${iso}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number) {
  const t = new Date(`${iso}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export function dowOf(iso: string) {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

export function weekInfo(p: Profile, dateISO: string): WeekInfo {
  const start = mondayOf(p.startOn);
  const mon = mondayOf(dateISO);
  const week = Math.max(1, Math.floor((d(mon) - d(start)) / (7 * DAY)) + 1);
  const wave = (((week - 1) % 4) + 1) as WeekInfo["wave"];
  let phase: Phase;
  let weeksToRace: number | null = null;
  let raceWeek = false;
  if (p.raceOn && d(p.raceOn) >= d(mon)) {
    weeksToRace = Math.floor((d(mondayOf(p.raceOn)) - d(mon)) / (7 * DAY));
    raceWeek = weeksToRace === 0;
    phase = weeksToRace <= 1 ? "taper" : weeksToRace <= 5 ? "peak" : weeksToRace <= 11 ? "build" : "base";
  } else {
    phase = Math.floor((week - 1) / 4) % 2 === 0 ? "base" : "build";
  }
  // Peak and taper don't take a scheduled deload; the taper is the deload.
  const deload = wave === 4 && (phase === "base" || phase === "build");
  return { week, wave, phase, deload, weeksToRace, raceWeek };
}

// ---------- Paces ----------
/** Pace targets in seconds per km from a recent 5k. Without one the plan prescribes by effort. */
export function paces(fiveKs: number | null) {
  if (!fiveKs) return null;
  const k5 = fiveKs / 5;
  return {
    interval: Math.round(k5 - 4), // 400s: a touch quicker than 5k pace
    threshold: Math.round(k5 + 8), // 1000s
    hyrox: Math.round(k5 + 25), // race-day 1 km between stations
    zone2: Math.round(k5 + 95),
  };
}
export function fmtPace(sPerKm: number) {
  const m = Math.floor(sPerKm / 60);
  const s = Math.round(sPerKm % 60);
  return `${m}:${String(s).padStart(2, "0")}/km`;
}

// ---------- Main lift waves ----------
type Scheme = { sets: number; reps: number; pct: number; rpe: number };
const WAVES: Record<Phase, Scheme[]> = {
  base: [
    { sets: 4, reps: 6, pct: 0.7, rpe: 7 },
    { sets: 4, reps: 5, pct: 0.75, rpe: 7.5 },
    { sets: 4, reps: 4, pct: 0.8, rpe: 8 },
    { sets: 3, reps: 5, pct: 0.6, rpe: 6 },
  ],
  build: [
    { sets: 4, reps: 5, pct: 0.75, rpe: 7.5 },
    { sets: 5, reps: 3, pct: 0.8, rpe: 8 },
    { sets: 4, reps: 3, pct: 0.85, rpe: 8.5 },
    { sets: 3, reps: 3, pct: 0.65, rpe: 6 },
  ],
  peak: [
    { sets: 3, reps: 3, pct: 0.8, rpe: 8 },
    { sets: 3, reps: 2, pct: 0.85, rpe: 8 },
    { sets: 2, reps: 2, pct: 0.875, rpe: 8.5 },
    { sets: 3, reps: 2, pct: 0.8, rpe: 7.5 },
  ],
  taper: [
    { sets: 2, reps: 3, pct: 0.75, rpe: 7 },
    { sets: 2, reps: 3, pct: 0.75, rpe: 7 },
    { sets: 2, reps: 3, pct: 0.75, rpe: 7 },
    { sets: 2, reps: 3, pct: 0.75, rpe: 7 },
  ],
};

function main(lift: MainLift, w: WeekInfo): PlanItem {
  const s = WAVES[w.phase][w.deload ? 3 : Math.min(w.wave, 3) - 1];
  return { key: MAIN_LIFT_KEY[lift], main: lift, sets: s.sets, reps: s.reps, pct: s.pct, rpe: s.rpe, note: w.deload ? "Deload: smooth and fast, leave plenty in the tank." : `Top set about RPE ${s.rpe}.` };
}

/** Accessory volume: deloads and the taper cut a set. */
function acc(key: string, sets: number, reps: number, repsTop: number, w: WeekInfo, extra: Partial<PlanItem> = {}): PlanItem {
  const cut = w.deload || w.phase === "taper" ? 1 : 0;
  return { key, sets: Math.max(1, sets - cut), reps, repsTop, rpe: 8, ...extra };
}

// ---------- The week ----------
export function dayPlan(p: Profile, dateISO: string): DayPlan {
  const w = weekInfo(p, dateISO);
  const dow = dowOf(dateISO);
  const key = `w${w.week}-${dow}`;
  const race = raceWeightsKg(p.sex, p.division);
  const lb = (k: string) => kgToLb(race[k]);
  const pc = paces(p.fiveKs);
  const easy = w.deload || w.phase === "taper";
  const doubles = p.division === "doubles";

  if (w.raceWeek && p.raceOn) {
    const raceDow = dowOf(p.raceOn);
    if (dow === raceDow) {
      return { key, dow, title: "Race day", focus: p.raceName ?? "Hyrox", kind: "sim", minutes: 90, partner: p.division === "doubles", blocks: [
        { label: "Race", note: "Start the first run slower than you want to. Walk nothing, rush nothing.", items: [{ key: "run", sets: 8, meters: 1000, pace: pc?.hyrox }, ...RACE.map((s) => station(s.key, 1, s.meters, s.reps, lb))] },
      ] };
    }
    if (dow === (raceDow + 6) % 7) {
      return { key, dow, title: "Shakeout", focus: "Day before the race", kind: "recover", minutes: 25, blocks: [
        { label: "Shakeout", items: [
          { key: "zone2_run", sets: 1, seconds: 15 * 60, pace: pc?.zone2, note: "Then 4 x 20-second strides." },
          { key: "mobility", sets: 1, seconds: 10 * 60 },
        ] },
      ] };
    }
  }

  switch (dow) {
    case 1: {
      const heavy = p.sex === "f" && p.division === "doubles" ? 1 : 1.2; // 152 kg is already heavy for Mom in mixed doubles
      const push = w.phase === "base" ? { sets: 4, meters: 15, weightLb: Math.round(lb("sled_push") * heavy), note: heavy > 1 ? "Heavier than race weight, short and strong." : "Race weight, short and strong." }
        : w.phase === "build" ? { sets: 4, meters: 25, weightLb: lb("sled_push"), note: "Race weight. Two pushes = one race lap." }
        : { sets: 2, meters: 50, weightLb: lb("sled_push"), note: "Race weight, full race distance, unbroken." };
      return { key, dow, title: "Lower strength", focus: "Squat + sled push", kind: "strength", minutes: 70, blocks: [
        { label: "Strength", items: [main("squat", w)] },
        { label: "Build", items: [
          acc("rdl", 3, 8, 10, w),
          acc("walking_lunge", 3, 10, 12, w, { perSide: true, note: "Dumbbells. Reps per leg." }),
          { key: "sled_push", ...push, sets: easy ? 2 : push.sets, rest: 120 },
        ] },
        { label: "Core", items: [acc("dead_bug", 3, 8, 10, w, { perSide: true, rpe: undefined })] },
        { label: "Flush", items: [{ key: "bike_erg", sets: 1, seconds: (easy ? 10 : 15) * 60, note: "Zone 2. Easy spin." }] },
      ] };
    }
    case 2: {
      const intervals: PlanItem = w.phase === "base"
        ? { key: "run", sets: easy ? 4 : 6, meters: 400, pace: pc?.interval, rest: 90, note: "Strong and even. Walk or jog the 90-second rest." }
        : w.phase === "build"
          ? { key: "run", sets: easy ? 3 : 5, meters: 1000, pace: pc?.threshold, rest: 90, note: "Threshold: hard but controlled, every rep the same." }
          : w.phase === "peak"
            ? { key: "run", sets: 6, meters: 1000, pace: pc?.hyrox, rest: 60, note: "Race pace with short rest. Practice the rhythm you'll hold on race day." }
            : { key: "run", sets: 3, meters: 1000, pace: pc?.hyrox, rest: 90, note: "Race pace, short and sharp." };
      const wb = w.phase === "base" ? { sets: 3, reps: 20 } : w.phase === "build" ? { sets: 4, reps: 25 } : { sets: 3, reps: 30 };
      return { key, dow, title: "Run + upper push", focus: "Intervals + bench", kind: "hybrid", minutes: 75, blocks: [
        { label: "Run", note: pc ? undefined : "No 5k time set yet, so go by feel: about 8 out of 10.", items: [intervals] },
        { label: "Strength", items: [main("bench", w)] },
        { label: "Build", items: [
          acc("incline_db_press", 3, 8, 10, w),
          acc("dips", 3, 8, 12, w),
          acc("face_pull", 3, 15, 20, w, { rpe: undefined }),
        ] },
        { label: "Station", items: [{ key: "wall_balls", sets: easy ? 2 : wb.sets, reps: wb.reps, weightLb: lb("wall_balls"), rest: 60, note: `${race.wall_balls} kg ball. Unbroken if you can.` }] },
      ] };
    }
    case 3: {
      const rounds = w.phase === "taper" || w.deload ? 2 : w.phase === "base" ? 3 : w.phase === "build" ? 4 : 5;
      const full = w.phase !== "base";
      const stations: PlanItem[] = [
        { key: "ski_erg", sets: 1, meters: full ? 1000 : 500 },
        { key: "row_erg", sets: 1, meters: full ? 1000 : 500 },
        { key: "wall_balls", sets: 1, reps: full ? 50 : 30, weightLb: lb("wall_balls") },
        { key: "farmers_carry", sets: 1, meters: full ? 200 : 100, weightLb: lb("farmers_carry"), note: "Per hand." },
        { key: "sandbag_lunge", sets: 1, meters: full ? 100 : 50, weightLb: lb("sandbag_lunge") },
      ].slice(0, rounds);
      return { key, dow, title: "Hyrox engine", focus: "Compromised running", kind: "engine", minutes: 25 + rounds * 9, blocks: [
        { label: `${rounds} rounds`, note: doubles ? "Run 1 km, go straight into the next station, rest 90 seconds. In doubles you'll only carry about half of each station on race day, so attack these faster than feels sustainable." : "Run 1 km, go straight into the next station, rest 90 seconds. The skill is running well on tired legs.", items: [
          { key: "run", sets: rounds, meters: 1000, pace: pc?.hyrox },
          ...stations,
        ] },
      ] };
    }
    case 4: {
      return { key, dow, title: "Lower hinge + sleds", focus: "Deadlift + pull, lunge, jump", kind: "strength", minutes: 75, blocks: [
        { label: "Strength", items: [main("deadlift", w)] },
        { label: "Build", items: [
          acc("bulgarian_split_squat", 3, 8, 10, w, { perSide: true }),
          { key: "sled_pull", sets: easy ? 2 : 4, meters: 25, weightLb: lb("sled_pull"), rest: 120, note: "Race weight. Two pulls = one race lap." },
          { key: "sandbag_lunge", sets: easy ? 2 : 3, meters: w.phase === "base" ? 20 : 25, weightLb: lb("sandbag_lunge"), rest: 90 },
          acc("ham_curl", 3, 10, 12, w),
        ] },
        { label: "Finisher", items: [{ key: "burpee_broad_jump", sets: easy ? 2 : 4, meters: 20, rest: 60, note: "Find a rhythm you could hold for 80 m." }] },
      ] };
    }
    case 5: {
      const z2 = w.phase === "base" ? 30 : w.phase === "build" ? 40 : w.phase === "peak" ? 45 : 20;
      return { key, dow, title: "Upper pull + Zone 2", focus: "Press, pull, carry, easy run", kind: "hybrid", minutes: 60 + z2, blocks: [
        { label: "Strength", items: [main("press", w)] },
        { label: "Build", items: [
          acc("pull_ups", 4, 6, 10, w, { rpe: undefined, note: "Add weight once you hit 4 x 10." }),
          acc("barbell_row", 4, 8, 10, w),
          { key: "farmers_carry", sets: easy ? 2 : 4, meters: 50, weightLb: Math.round(lb("farmers_carry") * 1.25), rest: 75, note: "Heavier than race weight. Per hand." },
          acc("db_curl", 2, 10, 12, w, { rpe: undefined }),
          acc("tricep_pushdown", 2, 12, 15, w, { rpe: undefined }),
        ] },
        { label: "Run", items: [{ key: "zone2_run", sets: 1, seconds: (w.deload ? 25 : z2) * 60, pace: pc?.zone2 }] },
      ] };
    }
    case 6: {
      const partner = true;
      const split = doubles ? " Doubles: run every km side by side, then split the station in quick turns (about 250 m ski or row, 25 wall balls, one sled length each)." : "";
      if (w.deload) {
        return { key, dow, title: "Partner flow", focus: "Easy, together", kind: "engine", minutes: 40, partner, blocks: [
          { label: "40 minutes, easy", note: "You go, they rest. Swap every station. Conversation pace.", items: [
            { key: "row_erg", sets: 4, meters: 500 },
            { key: "ski_erg", sets: 4, meters: 500 },
            { key: "walking_lunge", sets: 4, reps: 10, repsTop: 10, perSide: true },
          ] },
        ] };
      }
      if (w.phase === "peak" && w.weeksToRace !== null && w.weeksToRace === 3) {
        return { key, dow, title: "Race simulation", focus: "Full Hyrox, timed", kind: "sim", minutes: 100, partner, blocks: [
          { label: "Full simulation", note: `All 8 runs and 8 stations at race weight. Treat it like race day: same breakfast, same shoes.${split}`, items: [{ key: "run", sets: 8, meters: 1000, pace: pc?.hyrox }, ...RACE.map((s) => station(s.key, 1, s.meters, s.reps, lb))] },
        ] };
      }
      if (w.phase === "base") {
        const half = w.week % 2 === 1 ? RACE.slice(0, 4) : RACE.slice(4);
        return { key, dow, title: w.week % 2 === 1 ? "Half Hyrox: front" : "Half Hyrox: back", focus: "4 runs + 4 stations", kind: "sim", minutes: 50, partner, blocks: [
          { label: "For time", note: `1 km run before each station. Steady, not all-out. Write the time down.${split}`, items: [
            { key: "run", sets: 4, meters: 1000, pace: pc?.hyrox },
            ...half.map((s) => station(s.key, 1, s.meters, s.reps, lb)),
          ] },
        ] };
      }
      if (w.phase === "build") {
        return { key, dow, title: "Stations, short runs", focus: "All 8 stations, 500 m runs", kind: "sim", minutes: 70, partner, blocks: [
          { label: "For time", note: `500 m run, then the next station at full race distance and race weight.${split}`, items: [
            { key: "run", sets: 8, meters: 500, pace: pc?.hyrox },
            ...RACE.map((s) => station(s.key, 1, s.meters, s.reps, lb)),
          ] },
        ] };
      }
      if (w.phase === "taper") {
        return { key, dow, title: "Opener", focus: "Short and sharp", kind: "engine", minutes: 35, partner, blocks: [
          { label: "4 rounds", note: "500 m at race pace, then a quarter of a station. Leave feeling fast.", items: [
            { key: "run", sets: 4, meters: 500, pace: pc?.hyrox },
            station("sled_push", 1, 25, undefined, lb),
            station("burpee_broad_jump", 1, 20, undefined, lb),
            station("farmers_carry", 1, 50, undefined, lb),
            station("wall_balls", 1, undefined, 25, lb),
          ] },
        ] };
      }
      return { key, dow, title: "Race pace", focus: "8 x 1 km + half stations", kind: "sim", minutes: 80, partner, blocks: [
        { label: "For time", note: `Every run at race pace. Half of each station. This is your dress rehearsal.${split}`, items: [
          { key: "run", sets: 8, meters: 1000, pace: pc?.hyrox },
          ...RACE.map((s) => station(s.key, 1, s.meters ? Math.round(s.meters / 2) : undefined, s.reps ? s.reps / 2 : undefined, lb)),
        ] },
      ] };
    }
    default:
      return { key, dow, title: "Recover", focus: "Walk, mobility, rest", kind: "recover", minutes: 40, blocks: [
        { label: "Reset", note: "The work you did this week turns into fitness today. Sleep in, walk, stretch.", items: [
          { key: "walk", sets: 1, seconds: 30 * 60 },
          { key: "mobility", sets: 1, seconds: 15 * 60, note: "Hips, T-spine, calves, ankles." },
        ] },
      ] };
  }
}

function station(key: string, sets: number, meters: number | undefined, reps: number | undefined, lb: (k: string) => number): PlanItem {
  const loaded = ["sled_push", "sled_pull", "farmers_carry", "sandbag_lunge", "wall_balls"].includes(key);
  return { key, sets, meters, reps, weightLb: loaded ? lb(key) : undefined };
}

export function weekPlan(p: Profile, dateISO: string): { date: string; plan: DayPlan }[] {
  const mon = mondayOf(dateISO);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(mon, i);
    return { date, plan: dayPlan(p, date) };
  });
}

export function defaultProfile(personId: string, sex: Sex, today: string): Profile {
  return { personId, sex, division: "doubles", startOn: mondayOf(today), raceOn: null, raceName: null, fiveKs: null, tm: {} };
}
