import type { Block, Item, Program, Session, Week } from "../types";

// Rocky, 9. Football (tackle, fall) and soccer. Ages 8-10 are the best window for speed,
// agility and coordination, so this is mostly fast feet, ball mastery and bodyweight strength,
// built as games. Three 25-minute sessions a week, levels every four weeks.

const KEY = "rocky-all-sport";
type Level = 1 | 2 | 3;

const warmup: Block = {
  title: "Warm-up game",
  note: "4 minutes. Get breathing hard and laughing.",
  items: [
    { kind: "game", name: "Red light, green light sprints", dose: "2 min", cue: "Stop on a dime. Low hips when you stop." },
    { kind: "warmup", name: "Skips, high knees, side shuffles", dose: "2 lengths each" },
  ],
};

const combine = (label: string): Block => ({
  title: `Combine · ${label}`,
  note: "Do these first while you're fresh. Best try counts. Mom or Dad times the dash.",
  items: [
    { kind: "sprint", name: "20-yard dash", dose: "2 tries", rest: 120, test: "dash20" },
    { kind: "jump", name: "Broad jump", dose: "3 tries", rest: 45, cue: "Swing the arms, land and freeze.", test: "broad" },
    { kind: "skill", name: "Juggling record", dose: "3 tries", cue: "Feet and thighs count.", test: "juggle" },
    { kind: "core", name: "Plank hold", dose: "1 try", cue: "Stop when the hips sag.", test: "plank" },
  ],
});

function fastFeet(w: number, lv: Level): Session {
  const items: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Ladder (chalk or tape): one foot in each, two feet in each, side two-in", dose: "2 each pattern", cue: "Quiet feet. Balls of your feet." },
          { kind: "sprint", name: "Get-up sprints: lie on your belly, sprint 10 yards on GO", dose: "5 reps", rest: 45 },
          { kind: "skill", name: "Ball drop: catch a tennis ball after one bounce", dose: "6 reps", cue: "Start in an athletic stance. First step, not a hop." },
          { kind: "sprint", name: "5-10-5 shuttle", dose: "4 reps", rest: 60, cue: "Touch the line with your hand. Plant the outside foot." },
          { kind: "game", name: "Race someone 20 yards", dose: "2 races" },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Ladder: icky shuffle, in-in-out-out, crossovers", dose: "2 each pattern" },
            { kind: "sprint", name: "Backpedal 5, turn, sprint 10", dose: "5 reps", rest: 45, cue: "Open the hips, don't spin in a circle." },
            { kind: "game", name: "Mirror drill with a partner", dose: "4 x 15s", rest: 30, cue: "Stay square and low. Don't cross your feet." },
            { kind: "sprint", name: "Flying 10s (10 yards build, 10 fast)", dose: "4 reps", rest: 60 },
            { kind: "sprint", name: "5-10-5 shuttle", dose: "3 reps", rest: 60 },
          ]
        : [
            { kind: "skill", name: "Ladder: your fastest 3 patterns, timed", dose: "2 each" },
            { kind: "sprint", name: "W-cone cuts: sprint, plant, sprint", dose: "4 reps", rest: 60, cue: "Plant the outside foot, push off it hard." },
            { kind: "game", name: "Sharks and minnows or tag", dose: "4 rounds" },
            { kind: "sprint", name: "Reaction starts: partner points, you go", dose: "6 reps", rest: 40 },
            { kind: "sprint", name: "Hill sprints", dose: "4 x 10 yards", rest: 60 },
          ];
  return {
    key: `${KEY}-w${w}-a`,
    day: "Mon",
    title: "Fast Feet",
    focus: "Quick first step, sharp cuts.",
    minutes: 25,
    blocks: [warmup, { title: "Speed + agility", items }],
    swap: "Snowy day: ladder and ball drops in the garage or basement, then 3 x 20s fast feet in place.",
  };
}

function ballMaster(w: number, lv: Level): Session {
  const soccer: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Toe taps on the ball", dose: "3 x 30s", cue: "Light touches, eyes up." },
          { kind: "skill", name: "Sole rolls and inside-inside touches", dose: "2 x 30s each" },
          { kind: "skill", name: "Cone weave dribble, both feet", dose: "4 trips" },
          { kind: "skill", name: "Wall passes from 5 yards, one touch", dose: "20 each foot" },
          { kind: "skill", name: "Juggling practice", dose: "5 min", cue: "Count your best. Thigh-foot is fine." },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Pull-push and V-turns", dose: "2 x 30s each" },
            { kind: "skill", name: "Cruyff turn", dose: "10 each way" },
            { kind: "skill", name: "Wall pass, first touch into space, pass back", dose: "15 each foot", cue: "First touch goes away from the pressure." },
            { kind: "skill", name: "Weak foot only dribble", dose: "2 min" },
            { kind: "skill", name: "Juggling practice", dose: "5 min" },
          ]
        : [
            { kind: "skill", name: "Speed dribble 20 yards, timed", dose: "4 reps", rest: 45 },
            { kind: "skill", name: "Juggling: right, left, right, left", dose: "5 min" },
            { kind: "game", name: "1 v 1 vs. Dad or Leo: shield the ball", dose: "3 x 1 min", cue: "Arm out, body between them and the ball." },
            { kind: "skill", name: "Shooting on a target, both feet", dose: "10 each foot", cue: "Laces, toe down, land on the shooting foot." },
          ];
  const football: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Catches: high, low, chest", dose: "20 catches", cue: "Diamond hands. Look it all the way in." },
          { kind: "skill", name: "Ball security walk: high and tight", dose: "2 x 20 yards", cue: "Five points of pressure. Partner tries to knock it out." },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Over-the-shoulder catches, jogging", dose: "10 each side" },
            { kind: "skill", name: "Catch, tuck, and run 10 yards", dose: "6 reps" },
          ]
        : [
            { kind: "skill", name: "Catches on the run, both directions", dose: "10 each way" },
            { kind: "skill", name: "Scoop and score: fumble recovery", dose: "6 reps", cue: "Two hands, scoop through it, then tuck." },
          ];
  return {
    key: `${KEY}-w${w}-b`,
    day: "Wed",
    title: "Ball Master",
    focus: "Soccer touches and football hands.",
    minutes: 25,
    blocks: [
      { title: "Soccer", items: soccer },
      { title: "Football hands", items: football },
    ],
    swap: "Inside: toe taps, sole rolls and juggling with a soft ball in the basement. Catching with a foam football.",
  };
}

function strongBody(w: number, lv: Level, test: string | null): Session {
  const items: Item[] =
    lv === 1
      ? [
          { kind: "game", name: "Animal crawl: bear 10 yards, crab 10 yards, 5 frog jumps", dose: "2 rounds" },
          { kind: "lift", name: "Perfect push-ups", dose: "3 x 8", cue: "Straight like a plank. Chest to a fist." },
          { kind: "lift", name: "Squats", dose: "3 x 12", cue: "Sit back, chest up, heels down." },
          { kind: "lift", name: "Glute bridge", dose: "3 x 12" },
          { kind: "plyo", name: "Broad jump and freeze", dose: "3 x 3", cue: "Quiet landing like a ninja." },
          { kind: "core", name: "Plank + side plank", dose: "3 x 20s + 2 x 15s each side" },
          { kind: "skill", name: "Stand on one leg", dose: "3 x 20s each leg" },
        ]
      : lv === 2
        ? [
            { kind: "game", name: "Animal crawl: bear, crab, inchworm", dose: "2 rounds" },
            { kind: "lift", name: "Push-ups", dose: "3 x 10" },
            { kind: "lift", name: "Reverse lunges", dose: "3 x 8 each leg" },
            { kind: "lift", name: "Single-leg glute bridge", dose: "3 x 8 each leg" },
            { kind: "plyo", name: "Side-to-side bound and freeze", dose: "3 x 4 each side" },
            { kind: "plyo", name: "Jump rope", dose: "3 x 30s" },
            { kind: "core", name: "Hollow hold", dose: "3 x 15s", cue: "Banana shape. Low back on the floor." },
            { kind: "skill", name: "Stand on one leg, eyes closed", dose: "3 x 15s each leg" },
          ]
        : [
            { kind: "game", name: "Animal crawl relay vs. a sibling", dose: "2 rounds" },
            { kind: "lift", name: "Push-ups", dose: "4 x 10" },
            { kind: "lift", name: "Single-leg squat to a chair", dose: "3 x 6 each leg" },
            { kind: "core", name: "Plank shoulder taps", dose: "3 x 16" },
            { kind: "plyo", name: "Skater hops", dose: "3 x 6 each side" },
            { kind: "plyo", name: "Jump rope", dose: "3 x 45s" },
            { kind: "core", name: "Hollow hold", dose: "3 x 20s" },
          ];
  const blocks: Block[] = [warmup];
  if (test) blocks.push(combine(test));
  blocks.push({ title: "Strong body", items });
  return {
    key: `${KEY}-w${w}-c`,
    day: "Fri",
    title: test ? "Combine day" : "Strong Body",
    focus: test ? "Test day. Beat your old marks." : "Body-weight strength, landing and balance.",
    minutes: test ? 35 : 25,
    blocks,
  };
}

const LEVELS = ["", "Rookie", "Starter", "Captain"];
function week(n: number): Week {
  const lv: Level = n <= 4 ? 1 : n <= 8 ? 2 : 3;
  const test = n === 1 ? "first marks" : n === 5 || n === 9 ? `level ${lv}` : n === 12 ? "final" : null;
  return {
    n,
    phase: LEVELS[lv],
    theme: test ? "Combine week. Test on Friday." : ["", "Learn the moves.", "Faster and smoother.", "Game speed."][lv],
    sessions: [fastFeet(n, lv), ballMaster(n, lv), strongBody(n, lv, test)],
  };
}

export const rockyAllSport: Program = {
  key: KEY,
  athlete: "rocky",
  title: "All-Sport Athlete",
  sport: "Football + soccer",
  pillar: "vitality",
  tagline: "Fast feet, good hands, strong body.",
  summary:
    "Three 25-minute sessions a week for a 9-year-old who plays tackle football and soccer. Ages 8 to 10 are the prime window for speed, agility and coordination, so the plan is mostly fast feet, ball skills and body-weight strength, played as games. New level every 4 weeks, with a mini combine to see progress.",
  principles: [
    "Short and fun beats long and hard. Stop while he still wants more.",
    "Body weight only. Perfect reps before more reps.",
    "Both feet, both hands, both directions.",
    "Never run as punishment.",
    "Praise the effort he can control: first step, eyes up, quiet landing.",
  ],
  phases: [
    { name: "Rookie", weeks: "Weeks 1-4", goal: "Learn the patterns. First combine marks." },
    { name: "Starter", weeks: "Weeks 5-8", goal: "Faster feet, weak foot, harder holds." },
    { name: "Captain", weeks: "Weeks 9-12", goal: "Game speed, 1 v 1, single-leg strength." },
  ],
  metrics: [
    { key: "dash20", label: "20-yd dash", unit: "s", lowerIsBetter: true, how: "Hand timed from a standing start." },
    { key: "broad", label: "Broad jump", unit: "in", how: "Standing, to the back heel." },
    { key: "juggle", label: "Juggles", unit: "count", how: "Best in a row." },
    { key: "plank", label: "Plank", unit: "s", how: "Until the hips sag." },
  ],
  effortScale: "kid",
  levels: [
    { name: "Rookie", fromWeek: 1 },
    { name: "Starter", fromWeek: 5 },
    { name: "Captain", fromWeek: 9 },
  ],
  weeks: Array.from({ length: 12 }, (_, i) => week(i + 1)),
};
