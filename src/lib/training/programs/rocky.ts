import type { Block, Item, Program, Session, Week } from "../types";

// Rocky, 9. Soccer year-round (daily touches), a competitive baseball team in the spring,
// tackle football in late summer and fall. Basketball is wrapping up, so it isn't programmed.
// Ages 8-10 are the best window for speed, agility and coordination: short, game-like sessions.
// Week: touches every day, Fast Feet (Mon), Baseball: throw + field (Tue), Baseball: hit + catch (Thu),
// Strong Body (Sat, with a mini combine in weeks 1, 5, 9 and 12).

const KEY = "rocky-all-sport";
type Level = 1 | 2 | 3;
const lvOf = (n: number): Level => (n <= 4 ? 1 : n <= 8 ? 2 : 3);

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
    { kind: "sprint", name: "20-yard dash", dose: "2 tries", rest: 120, test: "dash20", parent: "Start the timer on his first move, stop it when his chest crosses the line." },
    { kind: "jump", name: "Broad jump", dose: "3 tries", rest: 45, cue: "Swing the arms, land and freeze.", test: "broad", parent: "Measure from the line to the back of his closest heel." },
    { kind: "skill", name: "Throw for distance (baseball, crow hop)", dose: "3 throws", rest: 45, test: "throw", parent: "Measure in feet to where it lands. Only after he's warmed up throwing." },
    { kind: "core", name: "Plank hold", dose: "1 try", cue: "Stop when the hips sag.", test: "plank" },
  ],
});

// ---------- Daily soccer touches ----------
function touches(n: number): Omit<Session, "key"> {
  const lv = lvOf(n);
  const items: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Toe taps", dose: "2 x 30s", cue: "Light touches, eyes up. Count them." },
          { kind: "skill", name: "Sole rolls, side to side", dose: "2 x 30s" },
          { kind: "skill", name: "Inside-inside (bell touches)", dose: "2 x 30s" },
          { kind: "skill", name: "Dribble around 4 cones or shoes, both feet", dose: "4 laps" },
          { kind: "skill", name: "Juggling", dose: "3 min", cue: "Feet and thighs count. Say your best out loud.", test: "juggle" },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Toe taps, then sole rolls", dose: "30s each" },
            { kind: "skill", name: "Pull-push and V-turns", dose: "2 x 30s each" },
            { kind: "skill", name: "Cruyff turn and step-over", dose: "10 each way" },
            { kind: "skill", name: "Wall passes, one touch, weak foot", dose: "20 reps", cue: "Lock the ankle. Hit through the middle of the ball." },
            { kind: "skill", name: "Juggling", dose: "3 min", test: "juggle" },
          ]
        : [
            { kind: "skill", name: "Fast footwork combo: taps, rolls, pull-push", dose: "3 x 30s", cue: "As fast as you can without losing it." },
            { kind: "skill", name: "Wall pass, first touch away, pass back", dose: "15 each foot", cue: "First touch goes into space, not under you." },
            { kind: "skill", name: "Moves at speed: Cruyff, scissors, La Croqueta", dose: "5 each way" },
            { kind: "skill", name: "Juggling, alternating feet", dose: "3 min", test: "juggle" },
          ];
  return {
    day: "Daily",
    title: "Soccer touches",
    focus: "Ball every day. 10 minutes is plenty.",
    minutes: 10,
    blocks: [{ title: "Touches", note: "Inside works fine: hallway, basement or garage with a size 4 ball or a smaller one.", items }],
  };
}

// ---------- Fast Feet ----------
function fastFeet(w: number, lv: Level): Session {
  const items: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Ladder (chalk or tape): one foot in each, two feet in each, side two-in", dose: "2 each pattern", cue: "Quiet feet. Balls of your feet." },
          { kind: "sprint", name: "Get-up sprints: lie on your belly, sprint 10 yards on GO", dose: "5 reps", rest: 45, parent: "Mix up when you say GO so he reacts, not guesses." },
          { kind: "skill", name: "Ball drop: catch a tennis ball after one bounce", dose: "6 reps", cue: "Start in an athletic stance. First step, not a hop.", parent: "Hold the ball at shoulder height, 3 big steps away. Drop it with no warning." },
          { kind: "sprint", name: "5-10-5 shuttle", dose: "4 reps", rest: 60, cue: "Touch the line with your hand. Plant the outside foot." },
          { kind: "game", name: "Race someone 20 yards", dose: "2 races" },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Ladder: icky shuffle, in-in-out-out, crossovers", dose: "2 each pattern" },
            { kind: "sprint", name: "Backpedal 5, turn, sprint 10", dose: "5 reps", rest: 45, cue: "Open the hips, don't spin in a circle." },
            { kind: "game", name: "Mirror drill with a partner", dose: "4 x 15s", rest: 30, cue: "Stay square and low. Don't cross your feet." },
            { kind: "sprint", name: "Steal starts: lead off, crossover, sprint 10 yards", dose: "5 reps", rest: 45, cue: "First step is a crossover, not a jab.", parent: "Pretend to be the pitcher. Lift your leg to send him." },
            { kind: "sprint", name: "5-10-5 shuttle", dose: "3 reps", rest: 60 },
          ]
        : [
            { kind: "skill", name: "Ladder: your fastest 3 patterns, timed", dose: "2 each" },
            { kind: "sprint", name: "W-cone cuts: sprint, plant, sprint", dose: "4 reps", rest: 60, cue: "Plant the outside foot, push off it hard." },
            { kind: "sprint", name: "Home to first, run through the bag", dose: "4 reps", rest: 60, cue: "Run through the base, not to it. Look down the line, not at the ball." },
            { kind: "sprint", name: "Reaction starts: partner points, you go", dose: "6 reps", rest: 40 },
            { kind: "sprint", name: "Hill sprints", dose: "4 x 10 yards", rest: 60 },
          ];
  return {
    key: `${KEY}-w${w}-a`,
    day: "Mon",
    title: "Fast Feet",
    focus: "Quick first step, sharp cuts.",
    minutes: 20,
    blocks: [warmup, { title: "Speed + agility", items }],
    swap: "Snowy day: ladder and ball drops in the garage or basement, then 3 x 20s fast feet in place.",
  };
}

// ---------- Baseball ----------
// Throw volume builds slowly through the winter. Pitch Smart (MLB/USA Baseball) for 9-10:
// 75 pitches max in a game, rest days after 21+ pitches, no curveballs, don't pitch and catch in the same game.
const armCare: Block = {
  title: "Arm warm-up",
  note: "Every throwing day, before the first throw. 4 minutes.",
  items: [
    { kind: "warmup", name: "Jog, then big arm circles forward and back", dose: "1 min + 10 each way" },
    { kind: "mobility", name: "Ys, Ts and Ws lying on your stomach", dose: "8 each", cue: "Thumbs up, squeeze your shoulder blades." },
    { kind: "warmup", name: "Wrist flips to a partner, 5 feet away", dose: "10", cue: "Elbow up at shoulder height, glove hand holds it. Snap the wrist.", parent: "Kneel close. Look for the ball coming off his fingertips with backspin." },
  ],
};

function throwField(w: number, lv: Level): Session {
  const dist = lv === 1 ? "30 to 45 ft" : lv === 2 ? "45 to 60 ft" : "60 to 75 ft";
  const throws = lv === 1 ? "20" : lv === 2 ? "25" : "30";
  const throwing: Item[] = [
    { kind: "skill", name: "One-knee throws", dose: "10 at 20 ft", cue: "Throwing-side knee down. Point the glove at the target, turn the chest, finish across the body.", parent: "Give him a target: your glove at his chest height." },
    { kind: "skill", name: "Power-position throws", dose: "10 at 30 ft", cue: "Feet sideways to the target, glove points, step and throw." },
    { kind: "skill", name: "Full throws", dose: `${throws} at ${dist}`, cue: "Step at the target. Throw through it, not at it.", parent: "Count the throws. Stop the day if he says the elbow or shoulder hurts (not muscle tired, hurts)." },
  ];
  if (lv === 3)
    throwing.push(
      { kind: "skill", name: "Crow-hop throws", dose: "8 at 75 ft", cue: "Hop to gather, then throw on a line." },
      { kind: "skill", name: "Bullpen, only if he pitches: fastballs and changeups", dose: "20 to 25 pitches", parent: "From 46 ft. Count every pitch. No curveballs at this age. Don't pitch two days in a row." },
    );
  const fielding: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Ready position, then 'alligator' grounders", dose: "15 rolled balls", cue: "Butt down, glove on the ground out front, top hand covers like a mouth.", parent: "Roll from 15 ft: 5 straight at him, 5 to the glove side, 5 to the throwing side." },
          { kind: "skill", name: "Field, shuffle, throw", dose: "10", cue: "Field it, two shuffles toward the target, throw." },
          { kind: "skill", name: "Tennis ball off the wall, short hops", dose: "2 x 10", cue: "Attack the ball. Soft hands give with it." },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Forehand and backhand grounders", dose: "10 each side", cue: "Backhand: catch it off the front foot, glove fingers down.", parent: "Roll or soft-hit from 25 ft, wide enough that he has to move." },
            { kind: "skill", name: "Fly balls: drop step, then catch above your head", dose: "10", cue: "Turn and run first, then look up. Two hands.", parent: "Toss tennis balls high and over his shoulder." },
            { kind: "skill", name: "Quick transfer race", dose: "3 x 10s", cue: "Glove to belly button, grab the four-seam grip, show the throw.", parent: "Count how many clean transfers in 10 seconds." },
          ]
        : [
            { kind: "skill", name: "Charge the slow roller, throw on the run", dose: "8", parent: "Roll it slow and soft from 30 ft." },
            { kind: "skill", name: "Double play feeds at second base", dose: "10", cue: "Underhand if close, chest-high to the bag." },
            { kind: "skill", name: "Relay: catch on the glove side, turn, throw", dose: "8", cue: "Turn to your glove side. Always." },
          ];
  return {
    key: `${KEY}-w${w}-bt`,
    day: "Tue",
    title: "Baseball: throw + field",
    focus: "Clean arm action, soft hands, quick feet.",
    minutes: 30,
    blocks: [armCare, { title: "Throwing", note: "Build the arm slowly. Throws go up a little each month.", items: throwing }, { title: "Fielding", items: fielding }],
    swap: "Inside: throw into a net or a rebounder in the garage, or rolled socks to a parent in the basement. Grounders with a tennis ball off a wall.",
  };
}

function hitCatch(w: number, lv: Level): Session {
  const hitting: Item[] = [
    { kind: "skill", name: "Dry swings in a mirror", dose: "10", cue: "Balance, load the hands back, small stride, swing, finish high.", parent: "Watch his head. It should stay still and his eyes level." },
    {
      kind: "skill",
      name: lv === 1 ? "Tee work: middle of the plate" : "Tee work: inside, middle, outside",
      dose: lv === 1 ? "3 x 10" : "3 x 10, one set at each spot",
      rest: 45,
      cue: "Hit the back of the ball. Line drives, not pop-ups.",
      parent: "Tee belt high, out in front of the plate. Inside pitches go further forward, outside ones deeper.",
    },
    {
      kind: "skill",
      name: "Soft toss from the side",
      dose: lv === 3 ? "4 x 10" : "3 x 10",
      rest: 45,
      cue: "Hands inside the ball. Keep the front shoulder closed until you swing.",
      parent: "Kneel at a 45° angle in front of him, off to the side, and toss underhand to his front hip. Use a net or wiffle balls so you're safe.",
    },
  ];
  if (lv >= 2) hitting.push({ kind: "skill", name: "Bottom-hand and top-hand tee swings (choke way up)", dose: "2 x 8 each hand", cue: "Short and quick to the ball.", parent: "Let him use a lighter bat or choke up near the barrel." });
  if (lv === 3) hitting.push({ kind: "game", name: "Situations: 'runner on third, less than two outs'", dose: "10 swings", cue: "Fly ball or ground ball to the right side scores the run.", parent: "Call a situation before each toss and ask him where he's trying to hit it." });
  const catching: Item[] = [
    { kind: "skill", name: "Glove work: throws to the glove side and backhand", dose: "20", cue: "Thumb up above the waist, thumb down below the waist.", parent: "Throw softly from 30 ft and move the target around." },
    { kind: "skill", name: "Pop-ups", dose: lv === 1 ? "8" : "12", cue: "Call it loud: 'I got it!' Catch it above your head.", parent: "Throw a tennis ball high in the air." },
  ];
  return {
    key: `${KEY}-w${w}-bh`,
    day: "Thu",
    title: "Baseball: hit + catch",
    focus: "Short, quick swing. Catch everything.",
    minutes: 30,
    blocks: [
      { title: "Warm-up", items: [{ kind: "warmup", name: "Jog, arm circles, 10 easy throws", dose: "3 min" }, { kind: "warmup", name: "Bat circles and easy swings", dose: "10" }] },
      { title: "Hitting", items: hitting },
      { title: "Catching", items: catching },
    ],
    swap: "Inside: tee into a net in the garage, or wiffle balls in the basement. Catching with a tennis ball off a wall.",
  };
}

// ---------- Strong Body ----------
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
            { kind: "core", name: "Med ball or soccer ball rotational throws against a wall", dose: "2 x 8 each side", cue: "Power comes from the hips, same as a swing." },
            { kind: "core", name: "Hollow hold", dose: "3 x 15s", cue: "Banana shape. Low back on the floor." },
          ]
        : [
            { kind: "game", name: "Animal crawl relay vs. a sibling", dose: "2 rounds" },
            { kind: "lift", name: "Push-ups", dose: "4 x 10" },
            { kind: "lift", name: "Single-leg squat to a chair", dose: "3 x 6 each leg" },
            { kind: "core", name: "Plank shoulder taps", dose: "3 x 16" },
            { kind: "plyo", name: "Skater hops", dose: "3 x 6 each side" },
            { kind: "core", name: "Rotational throws against a wall", dose: "3 x 8 each side" },
            { kind: "core", name: "Hollow hold", dose: "3 x 20s" },
          ];
  const blocks: Block[] = [warmup];
  if (test) blocks.push(combine(test));
  blocks.push({ title: "Strong body", items });
  return {
    key: `${KEY}-w${w}-c`,
    day: "Sat",
    title: test ? "Combine day" : "Strong Body",
    focus: test ? "Test day. Beat your old marks." : "Body-weight strength, landing and balance.",
    minutes: test ? 35 : 25,
    blocks,
  };
}

const LEVELS = ["", "Rookie", "Starter", "Captain"];
function week(n: number): Week {
  const lv = lvOf(n);
  const test = n === 1 ? "first marks" : n === 5 || n === 9 ? `level ${lv}` : n === 12 ? "final" : null;
  return {
    n,
    phase: LEVELS[lv],
    theme: test ? "Combine week. Test on Saturday." : ["", "Learn the moves.", "Faster and smoother.", "Game speed. Baseball season is close."][lv],
    sessions: [fastFeet(n, lv), throwField(n, lv), hitCatch(n, lv), strongBody(n, lv, test)],
  };
}

export const rockyAllSport: Program = {
  key: KEY,
  athlete: "rocky",
  title: "All-Sport Athlete",
  sport: "Soccer + baseball",
  pillar: "vitality",
  tagline: "Touches every day. Ready for baseball season.",
  summary:
    "Built for a 9-year-old who plays soccer all year, starts competitive baseball in the spring and plays tackle football in the fall. Soccer gets 10 minutes of touches every day. Baseball gets two 30-minute days a week (throw + field, hit + catch), with a parent feeding and catching: every drill says exactly what the parent does. One speed day and one strength day round it out. Throwing builds slowly through the winter so his arm is ready, not sore, when the team starts. Football hands come back in late summer.",
  principles: [
    "Short and fun beats long and hard. Stop while he still wants more.",
    "Throw count matters more than throw effort in the winter. Build slowly.",
    "Arm pain (not tired muscles) means stop for the day and tell Mom or Dad.",
    "Pitch Smart for ages 9-10: 75 pitches max in a game, no curveballs, rest days after pitching, don't pitch and catch in the same game.",
    "Both feet, both hands, both directions.",
    "Never run as punishment. Praise the effort he can control: first step, eyes up, quiet landing.",
  ],
  phases: [
    { name: "Rookie", weeks: "Weeks 1-4", goal: "Learn the throwing steps, alligator grounders, tee swings, first combine marks." },
    { name: "Starter", weeks: "Weeks 5-8", goal: "Longer throws, backhands and fly balls, all three tee spots, weak-foot touches." },
    { name: "Captain", weeks: "Weeks 9-12", goal: "Game speed: crow hops, bullpens if he pitches, situational hitting, steal starts." },
  ],
  metrics: [
    { key: "juggle", label: "Juggles", unit: "count", how: "Best in a row." },
    { key: "throw", label: "Throw", unit: "ft", how: "Crow hop, best of 3." },
    { key: "dash20", label: "20-yd dash", unit: "s", lowerIsBetter: true, how: "Hand timed from a standing start." },
    { key: "broad", label: "Broad jump", unit: "in", how: "Standing, to the back heel." },
    { key: "plank", label: "Plank", unit: "s", how: "Until the hips sag." },
  ],
  effortScale: "kid",
  levels: [
    { name: "Rookie", fromWeek: 1 },
    { name: "Starter", fromWeek: 5 },
    { name: "Captain", fromWeek: 9 },
  ],
  weeks: Array.from({ length: 12 }, (_, i) => week(i + 1)),
  daily: touches,
  covers: { daily: /\bsoccer\b/i },
};
