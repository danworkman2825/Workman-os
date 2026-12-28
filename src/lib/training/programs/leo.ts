import type { Block, Item, Program, Session, Week } from "../types";

// Leo, 16. Sprints and horizontal jumps for spring track (Utah high school season).
// 12 weeks from Mon Dec 21, 2026. Team practice usually opens in late February, which is week 10,
// so weeks 10-12 drop to two in-season strength days that sit on top of the coach's plan.

const KEY = "leo-track-2027";

const warmup = (extra: Item[] = []): Block => ({
  title: "Warm-up",
  note: "12 minutes. Same every speed day so it becomes automatic.",
  items: [
    { kind: "warmup", name: "Easy jog or bike", dose: "3 min", cue: "Nose breathing. Just get warm." },
    { kind: "warmup", name: "Leg swings, front and side", dose: "10 each leg, each way" },
    { kind: "warmup", name: "Walking lunge with reach", dose: "10 total" },
    { kind: "warmup", name: "A-march, A-skip, B-skip", dose: "2 x 20m each", cue: "Tall hips. Toe up, knee up, foot strikes under you." },
    { kind: "warmup", name: "High knees, butt kicks, carioca", dose: "2 x 15m each" },
    { kind: "warmup", name: "Straight-leg bounds", dose: "2 x 20m", cue: "Paw the ground back. Don't reach out in front." },
    { kind: "warmup", name: "Build-ups", dose: "3 x 50m at 70, 80, 90%", rest: 60 },
    ...extra,
  ],
});

const liftWarmup: Block = {
  title: "Warm-up",
  note: "8 minutes.",
  items: [
    { kind: "warmup", name: "Bike, row or jump rope", dose: "3 min" },
    { kind: "mobility", name: "World's greatest stretch", dose: "5 each side" },
    { kind: "warmup", name: "Glute bridge + bodyweight squat", dose: "2 x 10 each" },
    { kind: "warmup", name: "Pogo hops", dose: "2 x 10", cue: "Stiff ankles. Bounce off the ground fast." },
  ],
};

const cooldown: Block = {
  title: "Cool-down",
  items: [
    { kind: "mobility", name: "Couch stretch", dose: "60s each side", cue: "Squeeze the glute of the back leg." },
    { kind: "mobility", name: "90/90 hip switches", dose: "10 total" },
    { kind: "mobility", name: "Calf + soleus stretch on a wall", dose: "45s each, straight and bent knee" },
  ],
};

const testBlock = (when: string): Block => ({
  title: `Testing · ${when}`,
  note: "Fully warm, fresh legs, before anything else. Best of the attempts counts. Film the sprint on a phone and time it off the video.",
  items: [
    { kind: "sprint", name: "30m sprint from a 3-point start", dose: "3 tries", rest: 240, cue: "Timer starts on first movement.", test: "sprint30" },
    { kind: "jump", name: "Standing broad jump", dose: "3 tries", rest: 60, cue: "Measure to the back heel.", test: "broad" },
    { kind: "jump", name: "Standing triple jump (hop-step-jump)", dose: "3 tries", rest: 90, test: "triple" },
    { kind: "jump", name: "Vertical jump (wall reach)", dose: "3 tries", rest: 60, cue: "Chalk your fingers. Jump height = touch minus standing reach.", test: "vertical" },
  ],
});

type Band = 1 | 2 | 3 | 4;

function speedDay(w: number, band: Band, easy: boolean, test: boolean): Session {
  const blocks: Block[] = [warmup()];
  if (test) blocks.push(testBlock(w === 1 ? "baseline" : `week ${w}`));
  if (band === 1) {
    blocks.push(
      {
        title: "Acceleration",
        items: [
          { kind: "sprint", name: "Wall march", dose: "3 x 5 each leg", cue: "Body at 45 degrees. Drive the knee up, punch the foot down and back." },
          { kind: "sprint", name: "Wall switches", dose: "3 x 3", rest: 45 },
          { kind: "sprint", name: "Falling starts", dose: easy ? "4 x 10m" : "6 x 10m", rest: 90, cue: "Fall until you have to step, then push the ground behind you." },
          { kind: "sprint", name: "Hill sprints (moderate hill)", dose: easy ? "3 x 15m" : "4 x 15m", rest: 120, cue: "Walk back down. Every rep is fast or it doesn't count." },
        ],
      },
      {
        title: "Plyos",
        note: "About 60 foot contacts. Quality over fatigue.",
        items: [
          { kind: "plyo", name: "Pogo hops", dose: "3 x 15", rest: 45 },
          { kind: "plyo", name: "Broad jump and stick", dose: easy ? "2 x 3" : "4 x 3", rest: 60, cue: "Land quiet, knees over toes, hold 2 seconds." },
          { kind: "plyo", name: "Lateral line hops", dose: "3 x 10s", rest: 45 },
        ],
      },
      { title: "Core", items: [
        { kind: "core", name: "Dead bug", dose: "3 x 8 each side", cue: "Low back glued to the floor." },
        { kind: "core", name: "Side plank", dose: "2 x 30s each side" },
      ] },
    );
  } else if (band === 2) {
    blocks.push(
      {
        title: "Acceleration",
        items: [
          { kind: "sprint", name: "Wall switches, doubles and triples", dose: "3 x 3", rest: 45, cue: "Snap, don't float." },
          { kind: "sprint", name: "Resisted sprints (sled, band, or hill)", dose: easy ? "4 x 15m" : "6 x 15m", rest: 120, cue: "Load should slow you about 10%. Same posture as a free sprint." },
          { kind: "sprint", name: "3-point starts", dose: easy ? "3 x 20m" : "5 x 20m", rest: 150, cue: "First 3 steps: push, push, push. Eyes down, rise gradually." },
        ],
      },
      {
        title: "Plyos",
        note: "About 80 foot contacts.",
        items: [
          { kind: "plyo", name: "Low hurdle hops (or line hops)", dose: "4 x 5", rest: 60, cue: "Minimum ground time. Ankles stay stiff." },
          { kind: "plyo", name: "Single-leg hop and stick", dose: "3 x 3 each leg", rest: 60 },
          { kind: "plyo", name: "Double-leg bounds, continuous", dose: easy ? "2 x 3" : "4 x 3", rest: 75 },
        ],
      },
      { title: "Core", items: [
        { kind: "core", name: "Pallof press", dose: "3 x 10 each side" },
        { kind: "core", name: "Hanging knee raise", dose: "3 x 10" },
      ] },
    );
  } else if (band === 3) {
    blocks.push(
      {
        title: "Top speed",
        note: "Needs a dry, flat surface: an indoor track, a clear parking lot, or turf. Full rest. Stop the session if anything feels tight.",
        items: [
          { kind: "sprint", name: "Wicket runs (mini hurdles or shoes about 6 ft apart)", dose: "4 x 30m", rest: 120, cue: "Tall. Step over the opposite knee. Feet land under the hips." },
          { kind: "sprint", name: "Flying 20s (20m build + 20m fly)", dose: easy ? "3 reps" : "4 reps", rest: 240, cue: "Relax the face and hands. Fast is loose." },
        ],
      },
      {
        title: "Plyos",
        note: "About 70 foot contacts, high intensity.",
        items: [
          { kind: "plyo", name: "Drop jump (12 to 18 in box)", dose: "3 x 4", rest: 90, cue: "Step off, touch, explode up. If the heels crash, the box is too high." },
          { kind: "plyo", name: "Alternate-leg bounds", dose: easy ? "2 x 30m" : "4 x 30m", rest: 120, cue: "Hang in the air. Big knee, active foot." },
        ],
      },
      { title: "Core", items: [
        { kind: "core", name: "Hollow hold", dose: "3 x 20s" },
        { kind: "core", name: "Back extension", dose: "3 x 10" },
      ] },
    );
  } else {
    // In season: the coach runs speed. This is the first of two short strength days.
    return inSeason(w, "A", test);
  }
  blocks.push(cooldown);
  return {
    key: `${KEY}-w${w}-a`,
    day: "Mon",
    title: band === 3 ? "Top speed" : "Acceleration",
    focus: band === 1 ? "Learn to push the ground back. Stay low and patient." : band === 2 ? "Strong first 20m." : "Hit and hold top speed.",
    minutes: test ? 75 : 60,
    blocks,
    swap: "Snowed in: do the wall drills, plyos and core in the garage, swap sprints for 6 x 10s hard sled or car push, or bike sprints 6 x 8s.",
  };
}

function strengthDay(w: number, band: Band, easy: boolean): Session {
  if (band === 4) return inSeason(w, "B", false);
  const sets = (n: number) => (easy ? Math.max(2, n - 1) : n);
  const items: Item[] =
    band === 1
      ? [
          { kind: "lift", name: "Goblet squat", dose: `${sets(3)} x 8`, rest: 90, cue: "Elbows inside the knees, full depth, chest tall." },
          { kind: "lift", name: "Trap bar deadlift", dose: `${sets(4)} x 5 at RPE 7`, rest: 120, cue: "Push the floor away. Bar speed stays fast. Two reps left in the tank." },
          { kind: "lift", name: "Rear-foot elevated split squat", dose: `${sets(3)} x 8 each leg`, rest: 75 },
          { kind: "lift", name: "Nordic hamstring lower", dose: `${sets(3)} x 4`, rest: 90, cue: "Fight it all the way down, 3 to 5 seconds. Partner holds the ankles." },
          { kind: "lift", name: "Single-leg calf raise", dose: `${sets(3)} x 12 each leg`, rest: 45, cue: "Pause at the top." },
          { kind: "lift", name: "Push-ups + pull-ups", dose: `${sets(3)} x 12 + ${sets(3)} x 6`, rest: 60, cue: "Band-assist the pull-ups if needed." },
          { kind: "core", name: "Copenhagen plank", dose: "2 x 15s each side", cue: "Groin injury insurance for sprinters." },
        ]
      : band === 2
        ? [
            { kind: "lift", name: "Trap bar deadlift", dose: `${sets(5)} x 3 at RPE 8`, rest: 150, cue: "Explode up every rep." },
            { kind: "plyo", name: "Box jump, paired with each deadlift set", dose: `${sets(5)} x 2`, rest: 60, cue: "Step down. Never jump down." },
            { kind: "lift", name: "Rear-foot elevated split squat", dose: `${sets(4)} x 6 each leg`, rest: 90, cue: "Heavier than last block." },
            { kind: "lift", name: "Single-leg RDL", dose: `${sets(3)} x 8 each leg`, rest: 60 },
            { kind: "lift", name: "Nordic hamstring lower", dose: `${sets(3)} x 5`, rest: 90 },
            { kind: "lift", name: "Calf raise, loaded", dose: `${sets(4)} x 10`, rest: 45 },
            { kind: "lift", name: "Dumbbell bench + chin-ups", dose: `${sets(4)} x 6 each`, rest: 75 },
          ]
        : [
            { kind: "lift", name: "Trap bar deadlift, fast", dose: `${sets(3)} x 3 at RPE 7`, rest: 150, cue: "Same weight as block 2, more speed." },
            { kind: "lift", name: "High box step-up", dose: `${sets(3)} x 5 each leg`, rest: 75, cue: "Drive through the top foot. No push off the back leg." },
            { kind: "lift", name: "Nordic hamstring lower", dose: `${sets(2)} x 5`, rest: 90 },
            { kind: "lift", name: "Banded hip flexor march", dose: `${sets(3)} x 10 each leg`, rest: 45, cue: "Knee to hip height fast. This is your front-side mechanics." },
            { kind: "lift", name: "Isometric calf hold (top of raise)", dose: `${sets(3)} x 30s`, rest: 45 },
            { kind: "lift", name: "Dumbbell bench + pull-ups", dose: `${sets(3)} x 6 each`, rest: 75 },
          ];
  return {
    key: `${KEY}-w${w}-b`,
    day: "Tue",
    title: "Strength",
    focus: band === 1 ? "Learn the lifts. Own every rep." : band === 2 ? "Heavy and fast. Strength turns into speed." : "Keep the strength. Spend energy on speed.",
    minutes: 55,
    blocks: [liftWarmup, { title: "Lift", items }, cooldown],
  };
}

function jumpDay(w: number, band: Band, easy: boolean): Session | null {
  if (band === 4) return null;
  const blocks: Block[] = [warmup()];
  if (band === 1) {
    blocks.push(
      { title: "Jump technique", note: "No pit in winter? Land on grass, turf or a crash mat. Effort is about rhythm, not distance.", items: [
        { kind: "jump", name: "Penultimate step drill (walking, then jogging)", dose: "3 x 5", cue: "Long-short: lower on the second to last step, then pop up off the last." },
        { kind: "jump", name: "Short approach pop-ups (4 to 6 steps)", dose: easy ? "4 reps" : "6 reps", rest: 60, cue: "Tall at takeoff. Drive the free knee to hip height and hold it." },
        { kind: "plyo", name: "Skips for height, then for distance", dose: "3 x 20m each", rest: 45 },
      ] },
      { title: "Acceleration 2", items: [
        { kind: "sprint", name: "Standing starts", dose: easy ? "3 x 20m" : "4 x 20m", rest: 120 },
      ] },
      { title: "Single-leg", items: [
        { kind: "plyo", name: "Lateral bound and stick", dose: "3 x 4 each side", rest: 60 },
      ] },
    );
  } else if (band === 2) {
    blocks.push(
      { title: "Jump technique", items: [
        { kind: "jump", name: "Penultimate step drill, running", dose: "3 x 5" },
        { kind: "jump", name: "6 to 8 step approach pop-ups", dose: easy ? "5 reps" : "8 reps", rest: 75, cue: "Same rhythm every time. Speed you can control." },
        { kind: "plyo", name: "Alternate-leg bounds", dose: easy ? "2 x 20m" : "4 x 20m", rest: 90 },
        { kind: "plyo", name: "Single-leg hops", dose: "3 x 4 each leg", rest: 75, cue: "This is the hop phase of the triple. Cycle the leg." },
      ] },
      { title: "Sprint + throws", items: [
        { kind: "sprint", name: "3-point starts", dose: easy ? "3 x 30m" : "4 x 30m", rest: 180 },
        { kind: "plyo", name: "Med ball overhead back toss", dose: "4 x 3", rest: 60, cue: "Triple extension, like a jump." },
        { kind: "plyo", name: "Med ball scoop toss forward", dose: "4 x 3", rest: 60 },
      ] },
    );
  } else {
    blocks.push(
      { title: "Approach + jumps", note: "Mark your run-up today and keep it. Consistent steps win meets.", items: [
        { kind: "jump", name: "Full approach run-throughs (12 to 16 steps)", dose: "6 reps", rest: 120, cue: "Check the mark at 4 steps out. Don't chop the last strides." },
        { kind: "jump", name: "Short-approach long jumps", dose: easy ? "3 reps" : "4 reps", rest: 120 },
        { kind: "jump", name: "Hop-step-jump from 6 steps", dose: easy ? "3 reps" : "4 reps", rest: 120, cue: "Even rhythm: da, da, DA." },
      ] },
      { title: "Speed", items: [
        { kind: "sprint", name: "In-and-outs (20m build, 10 fast, 10 float, 10 fast)", dose: easy ? "2 reps" : "3 reps", rest: 300, cue: "Float means relax at the same speed, not slow down." },
      ] },
    );
  }
  blocks.push(cooldown);
  return {
    key: `${KEY}-w${w}-c`,
    day: "Thu",
    title: "Jumps",
    focus: band === 1 ? "Rhythm and takeoff position." : band === 2 ? "Faster approach, same takeoff." : "Build the full run-up.",
    minutes: 60,
    blocks,
    swap: "Snowed in: penultimate drills and pop-ups onto a mat in a gym, or skip to the throws and single-leg work in the garage.",
  };
}

function capacityDay(w: number, band: Band, easy: boolean): Session | null {
  if (band === 4) return null;
  const tempoReps = band === 1 ? (easy ? 6 : 8) : band === 2 ? (easy ? 6 : 10) : 0;
  const run: Item[] =
    band === 3
      ? [
          { kind: "conditioning", name: "Speed endurance: 120m at 90%", dose: easy ? "2 reps" : "3 reps", rest: 420, cue: "Full recovery. Only on a dry track or turf. Otherwise 6 x 60m at 90%, 3 min rest." },
        ]
      : [
          { kind: "conditioning", name: "Tempo 100s at 65 to 70%", dose: `${tempoReps} x 100m`, rest: 60, cue: "About 17 seconds each. Walk 100m back. Smooth, never straining." },
        ];
  return {
    key: `${KEY}-w${w}-d`,
    day: "Sat",
    title: band === 3 ? "Speed endurance" : "Power + tempo",
    focus: band === 3 ? "Hold form when it hurts." : "Upper body power and an aerobic base for the 200.",
    minutes: 50,
    blocks: [
      liftWarmup,
      { title: "Power", items: [
        { kind: "plyo", name: "Med ball rotational throw", dose: "3 x 5 each side", rest: 45 },
        { kind: band === 2 ? "lift" : "plyo", name: band === 2 ? "Kettlebell swing" : "Med ball overhead back toss", dose: band === 2 ? "4 x 10" : "3 x 3", rest: 60 },
        { kind: "lift", name: "Dumbbell push press", dose: band === 1 ? "3 x 6" : "4 x 5", rest: 75 },
        { kind: "lift", name: "Chin-ups + single-arm dumbbell bench", dose: "3 x 6 + 3 x 8 each", rest: 60 },
      ] },
      { title: band === 3 ? "Run" : "Tempo", items: run },
      cooldown,
    ],
    swap: "No dry surface: bike 10 x 30s moderate / 30s easy, or jump rope 8 x 1 min with 1 min rest.",
  };
}

function inSeason(w: number, which: "A" | "B", test: boolean): Session {
  const a: Block = { title: "In-season strength A", note: "Do this on a practice day that's at least two days before a meet. 30 minutes, then you're done.", items: [
    { kind: "lift", name: "Trap bar deadlift, fast", dose: "3 x 3 at RPE 7", rest: 150 },
    { kind: "lift", name: "Rear-foot elevated split squat", dose: "2 x 5 each leg", rest: 90 },
    { kind: "lift", name: "Nordic hamstring lower", dose: "2 x 4", rest: 90 },
    { kind: "lift", name: "Push-ups + pull-ups", dose: "2 x 10 + 2 x 6", rest: 60 },
    { kind: "core", name: "Copenhagen plank", dose: "2 x 15s each side" },
  ] };
  const b: Block = { title: "In-season strength B", note: "Short and snappy. Skip it in a week with two meets.", items: [
    { kind: "plyo", name: "Dumbbell jump squat (light)", dose: "3 x 3", rest: 90, cue: "Fast off the floor." },
    { kind: "lift", name: "Single-leg RDL", dose: "2 x 6 each leg", rest: 60 },
    { kind: "lift", name: "Isometric calf hold", dose: "3 x 30s", rest: 45 },
    { kind: "plyo", name: "Med ball scoop toss", dose: "3 x 3", rest: 60 },
    { kind: "core", name: "Hollow hold + side plank", dose: "2 x 20s each", rest: 30 },
  ] };
  const blocks: Block[] = [liftWarmup];
  if (test) blocks.push(testBlock("final"));
  blocks.push(which === "A" ? a : b, cooldown);
  return {
    key: `${KEY}-w${w}-${which === "A" ? "a" : "b"}`,
    day: which === "A" ? "Tue" : "Fri",
    title: which === "A" ? "In-season strength A" : "In-season strength B",
    focus: "Your coach runs speed and jumps now. This keeps the strength you built.",
    minutes: test ? 60 : 30,
    blocks,
  };
}

// Leo boxes on a heavy bag in his room. Good conditioning, as long as it never takes from speed days.
function bagDay(w: number, band: Band): Session {
  const inSeason = band === 4;
  const rounds = inSeason ? 4 : band === 1 ? 6 : 8;
  return {
    key: `${KEY}-w${w}-bag`,
    day: "Wed/Sun",
    title: "Bag rounds",
    focus: "Optional. Conditioning and fun, never the day before a speed day.",
    minutes: inSeason ? 15 : 25,
    optional: true,
    blocks: [
      { title: "Warm-up", items: [
        { kind: "warmup", name: "Jump rope", dose: "3 min", cue: "Light and bouncy. Same stiff ankles as pogos." },
        { kind: "warmup", name: "Shadowbox", dose: "2 x 2 min", rest: 30, cue: "Hands back to your face after every punch." },
      ] },
      { title: "Bag", note: "Wrap your hands. 7 out of 10 effort: you should be able to talk between rounds.", items: [
        { kind: "conditioning", name: "Bag rounds", dose: `${rounds} x 2 min`, rest: 60, cue: "Exhale on every punch. Turn the back hip and foot on the cross. Move your feet." },
        { kind: "conditioning", name: "Last 20 seconds of each round: fast straight punches", dose: "every round", cue: "Speed, not power. Stay relaxed." },
      ] },
      { title: "Finish", items: [
        { kind: "core", name: "Dead bug + side plank", dose: "2 x 8 each + 2 x 30s each side" },
        { kind: "mobility", name: "Doorway pec stretch + thoracic rotations", dose: "45s + 8 each side", cue: "Boxing rounds the shoulders forward. Open them back up." },
      ] },
    ],
  };
}

function week(n: number): Week {
  const band: Band = n <= 3 ? 1 : n <= 6 ? 2 : n <= 9 ? 3 : 4;
  const easy = n === 6;
  const test = n === 1 || n === 6 || n === 12;
  const phase = ["", "Foundation", "Acceleration", "Top speed", "Season"][band];
  const theme =
    n === 1 ? "Baseline tests, then learn the patterns." :
    n === 6 ? "Lighter week. Re-test on Monday." :
    n === 10 ? "Team practice starts. Your coach's plan comes first." :
    n === 12 ? "Final tests. See how far you came." :
    ["", "Posture, landings and the lifts.", "Push the ground. Get strong.", "Fast, loose, elastic.", "Stay strong on top of practice."][band];
  const sessions = [speedDay(n, band, easy, test), strengthDay(n, band, easy), jumpDay(n, band, easy), capacityDay(n, band, easy), bagDay(n, band)].filter(
    (s): s is Session => s !== null,
  );
  return { n, phase, theme, easy, sessions };
}

export const leoTrack: Program = {
  key: KEY,
  athlete: "leo",
  title: "Spring Track",
  sport: "Sprints + jumps",
  pillar: "vitality",
  tagline: "Twelve weeks to your fastest spring.",
  summary:
    "A 12-week off-season build for a high school sprinter and long/triple jumper. Four days a week through February: acceleration, strength, jump technique and tempo, plus optional bag rounds for the boxing he already does. When team practice opens in late February it drops to two short strength days so it never competes with the coach.",
  principles: [
    "Speed is trained fresh. Full rest between sprints, and stop the moment form breaks.",
    "Strength makes speed: the trap bar, split squats and Nordics carry the whole plan.",
    "Nordics and Copenhagens are hamstring and groin insurance. Don't skip them.",
    "Count foot contacts. More plyos is not better; sharper plyos are.",
    "Hand-timed sprints run fast. Compare Leo to Leo, not to meet results.",
    "Once the season starts, the coach's plan wins.",
    "A gym membership covers everything here: trap bar, sled, boxes, med balls and a track or turf in winter.",
    "Bag rounds and pickup basketball are great, just not the day before a speed or jump day.",
  ],
  phases: [
    { name: "Foundation", weeks: "Weeks 1-3", goal: "Posture, landings, learn the lifts, baseline tests." },
    { name: "Acceleration", weeks: "Weeks 4-6", goal: "Resisted sprints, heavier strength, approach rhythm. Week 6 is light with a re-test." },
    { name: "Top speed", weeks: "Weeks 7-9", goal: "Wickets, flying sprints, full run-up, speed endurance." },
    { name: "Season", weeks: "Weeks 10-12", goal: "Two short strength days on top of team practice. Final test in week 12." },
  ],
  target: { label: "Team practice", date: "2027-02-22" },
  metrics: [
    { key: "sprint30", label: "30m sprint", unit: "s", lowerIsBetter: true, how: "3-point start, hand timed from video." },
    { key: "broad", label: "Broad jump", unit: "in", how: "Standing, to the back heel." },
    { key: "triple", label: "Standing triple", unit: "in", how: "Hop-step-jump from standing." },
    { key: "vertical", label: "Vertical", unit: "in", how: "Wall reach, touch minus standing reach." },
  ],
  effortScale: "rpe",
  gymStyle: true,
  weeks: Array.from({ length: 12 }, (_, i) => week(i + 1)),
};
