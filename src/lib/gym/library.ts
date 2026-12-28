// Exercise library for Dad and Mom's gym + Hyrox training.
// "measure" decides how a set is logged:
//   load      weight (lb) x reps
//   body      reps, optional added weight
//   distance  meters + time (runs, erg work)  -> pace
//   carry     weight (lb) + meters (sleds, carries, lunges)
//   time      seconds (holds)
//   check     just a tap (warm-ups, sprints, jumps)
export type Measure = "load" | "body" | "distance" | "carry" | "time" | "check";
export type Category = "squat" | "hinge" | "push" | "pull" | "single-leg" | "core" | "arms" | "engine" | "hyrox" | "run";

export type Exercise = {
  key: string;
  name: string;
  measure: Measure;
  category: Category;
  barbell?: boolean; // plate math
  upper?: boolean; // +5 lb steps instead of +10
  rest: number; // default rest seconds
  cue?: string; // one coaching cue shown in the logger
};

const E = (key: string, name: string, measure: Measure, category: Category, rest: number, extra: Partial<Exercise> = {}): Exercise => ({
  key,
  name,
  measure,
  category,
  rest,
  ...extra,
});

export const EXERCISES: Exercise[] = [
  // Main lifts
  E("back_squat", "Back squat", "load", "squat", 180, { barbell: true, cue: "Brace, sit between the hips, drive the floor away." }),
  E("front_squat", "Front squat", "load", "squat", 150, { barbell: true, cue: "Elbows high, chest tall the whole way." }),
  E("deadlift", "Deadlift", "load", "hinge", 180, { barbell: true, cue: "Push the floor, bar stays on the legs." }),
  E("trap_bar_deadlift", "Trap bar deadlift", "load", "hinge", 150, { cue: "Hips and shoulders rise together." }),
  E("rdl", "Romanian deadlift", "load", "hinge", 120, { barbell: true, cue: "Soft knees, hips back until the hamstrings load." }),
  E("hip_thrust", "Hip thrust", "load", "hinge", 90, { barbell: true }),
  E("bench_press", "Bench press", "load", "push", 150, { barbell: true, upper: true, cue: "Shoulder blades pinned, touch and drive." }),
  E("incline_db_press", "Incline DB press", "load", "push", 90, { upper: true }),
  E("ohp", "Strict press", "load", "push", 120, { barbell: true, upper: true, cue: "Squeeze glutes, head through at the top." }),
  E("db_shoulder_press", "DB shoulder press", "load", "push", 90, { upper: true }),
  E("dips", "Dips", "body", "push", 90, { upper: true }),
  E("push_ups", "Push-ups", "body", "push", 60, { upper: true }),
  E("pull_ups", "Pull-ups", "body", "pull", 120, { upper: true, cue: "Full hang to chin over, no kip." }),
  E("chin_ups", "Chin-ups", "body", "pull", 120, { upper: true }),
  E("barbell_row", "Barbell row", "load", "pull", 120, { barbell: true, upper: true }),
  E("db_row", "One-arm DB row", "load", "pull", 75, { upper: true }),
  E("lat_pulldown", "Lat pulldown", "load", "pull", 75, { upper: true }),
  E("cable_row", "Seated cable row", "load", "pull", 75, { upper: true }),
  E("face_pull", "Face pull", "load", "pull", 60, { upper: true }),
  // Single leg
  E("walking_lunge", "Walking lunge", "load", "single-leg", 90, { cue: "Back knee kisses the floor." }),
  E("bulgarian_split_squat", "Bulgarian split squat", "load", "single-leg", 90),
  E("step_up", "Box step-up", "load", "single-leg", 75),
  E("leg_press", "Leg press", "load", "squat", 120),
  E("ham_curl", "Hamstring curl", "load", "hinge", 60),
  E("calf_raise", "Calf raise", "load", "single-leg", 60),
  // Core and arms
  E("dead_bug", "Dead bug", "body", "core", 45),
  E("plank", "Plank", "time", "core", 45),
  E("hanging_knee_raise", "Hanging knee raise", "body", "core", 60),
  E("pallof_press", "Pallof press", "load", "core", 45, { upper: true }),
  E("ab_wheel", "Ab wheel", "body", "core", 60),
  E("db_curl", "DB curl", "load", "arms", 60, { upper: true }),
  E("tricep_pushdown", "Tricep pushdown", "load", "arms", 60, { upper: true }),
  // Engine
  E("run", "Run", "distance", "run", 90),
  E("zone2_run", "Zone 2 run", "distance", "run", 0, { cue: "Nose-breathing pace. You could hold a conversation." }),
  E("treadmill_run", "Treadmill run", "distance", "run", 90),
  E("bike_erg", "Bike erg", "distance", "engine", 60),
  E("assault_bike", "Assault bike", "time", "engine", 60),
  // Hyrox stations (race order)
  E("ski_erg", "SkiErg", "distance", "hyrox", 90, { cue: "Hinge and crunch, arms finish the pull." }),
  E("sled_push", "Sled push", "carry", "hyrox", 120, { cue: "Arms locked, low hips, short fast steps." }),
  E("sled_pull", "Sled pull", "carry", "hyrox", 120, { cue: "Sit back, hand over hand, walk it back fast." }),
  E("burpee_broad_jump", "Burpee broad jump", "distance", "hyrox", 90, { cue: "Step up if you need to, jump far, keep moving." }),
  E("row_erg", "Row", "distance", "hyrox", 90, { cue: "Legs, body, arms. Long strokes, about 26 per minute." }),
  E("farmers_carry", "Farmers carry", "carry", "hyrox", 90, { cue: "Tall, fast feet, don't set them down." }),
  E("sandbag_lunge", "Sandbag lunges", "carry", "hyrox", 90, { cue: "Back knee touches every rep. Steady rhythm." }),
  E("wall_balls", "Wall balls", "load", "hyrox", 90, { cue: "Squat deep, throw with the legs, sets of 10 to 25." }),
  // Recovery
  E("mobility", "Mobility flow", "time", "core", 0),
  E("walk", "Easy walk", "distance", "run", 0),
];

const BY_KEY = new Map(EXERCISES.map((e) => [e.key, e]));

/**
 * Unknown keys (custom exercises) look like "custom:Cable fly". Moves from a kid's training plan
 * carry how they're logged: "body:Nordic hamstring lower", "check:Pogo hops".
 */
export function exercise(key: string): Exercise {
  const hit = BY_KEY.get(key);
  if (hit) return hit;
  const typed = key.match(/^(load|body|distance|carry|time|check):(.+)$/);
  if (typed) return { key, name: typed[2], measure: typed[1] as Measure, category: "arms", upper: true, rest: 60 };
  const name = key.startsWith("custom:") ? key.slice(7) : key;
  return { key, name, measure: "load", category: "arms", rest: 90 };
}

export const CATEGORY_LABEL: Record<Category, string> = {
  squat: "Squat",
  hinge: "Hinge",
  push: "Push",
  pull: "Pull",
  "single-leg": "Single leg",
  core: "Core",
  arms: "Arms",
  engine: "Engine",
  hyrox: "Hyrox station",
  run: "Run",
};

// ---------- Hyrox race ----------
export type Division = "open" | "pro" | "doubles";
export type Sex = "m" | "f";

/** The race in order: 8 x (1 km run + station). */
export const RACE: { key: string; label: string; meters?: number; reps?: number }[] = [
  { key: "ski_erg", label: "SkiErg", meters: 1000 },
  { key: "sled_push", label: "Sled push", meters: 50 },
  { key: "sled_pull", label: "Sled pull", meters: 50 },
  { key: "burpee_broad_jump", label: "Burpee broad jumps", meters: 80 },
  { key: "row_erg", label: "Row", meters: 1000 },
  { key: "farmers_carry", label: "Farmers carry", meters: 200 },
  { key: "sandbag_lunge", label: "Sandbag lunges", meters: 100 },
  { key: "wall_balls", label: "Wall balls", reps: 100 },
];

/** Segment list for a full simulation: run, station, run, station... */
export const SIM_SEGMENTS = RACE.flatMap((s, i) => [
  { key: "run", label: `Run ${i + 1}`, meters: 1000 },
  { key: s.key, label: s.label, meters: s.meters, reps: s.reps },
]);

const KG = 2.20462;
export const kgToLb = (kg: number) => Math.round(kg * KG);

/**
 * Race weights in kg, 2025/26 standards. Mixed doubles races every station at the Men's Open
 * load (152/103 kg sleds, 2 x 24 kg carry, 20 kg bag, 6 kg ball) for both partners.
 */
export function raceWeightsKg(sex: Sex, division: Division): Record<string, number> {
  const menOpen = { sled_push: 152, sled_pull: 103, farmers_carry: 24, sandbag_lunge: 20, wall_balls: 6 };
  if (division === "doubles") return menOpen;
  if (division === "pro") return sex === "f" ? menOpen : { sled_push: 202, sled_pull: 153, farmers_carry: 32, sandbag_lunge: 30, wall_balls: 9 };
  return sex === "f" ? { sled_push: 102, sled_pull: 78, farmers_carry: 16, sandbag_lunge: 10, wall_balls: 4 } : menOpen;
}

export const DIVISION_LABEL: Record<Division, string> = { open: "Open", pro: "Pro", doubles: "Mixed doubles" };
