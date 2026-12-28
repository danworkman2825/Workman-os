import type { Block, Item, Program, Session, Week } from "../types";

// Goldie, 7. Tumbling. Flexibility, handstands, core shapes and safe landings.
// Skills are drills that are safe at home on grass or a mat. Anything inverted with rotation
// is done with a parent spotting, and nothing past a round-off at home.

const KEY = "goldie-tumble";
type Level = 1 | 2 | 3;

const warmup: Block = {
  title: "Get warm first",
  note: "Stretching cold muscles doesn't work. 3 minutes.",
  items: [
    { kind: "warmup", name: "Jumping jacks", dose: "30" },
    { kind: "warmup", name: "Jog in place, then skip around the room", dose: "1 min" },
    { kind: "warmup", name: "Arm circles + wrist circles", dose: "10 each way", cue: "Wrists hold you up in a handstand. Warm them up." },
  ],
};

function flex(w: number, lv: Level): Session {
  const bridge: Item =
    lv === 1
      ? { kind: "skill", name: "Bridge from the floor", dose: "3 x 5s hold", cue: "Push the floor away. Shoulders over hands." }
      : lv === 2
        ? { kind: "skill", name: "Bridge, then rock forward and back", dose: "3 x 10s", cue: "Straight arms." }
        : { kind: "skill", name: "Bridge with one leg up", dose: "3 x 5s each leg", cue: "Ready for a walkover later." };
  return {
    key: `${KEY}-w${w}-a`,
    day: "Tue",
    title: "Flex + Bridge",
    focus: "Splits, pike, straddle and a strong bridge.",
    minutes: 20,
    blocks: [
      warmup,
      { title: "Stretch", note: "Breathe out and sink. Stretch should feel strong, never sharp.", items: [
        { kind: "mobility", name: "Butterfly", dose: "30s" },
        { kind: "mobility", name: "Pike reach", dose: "3 x 20s", cue: "Knees straight, toes pointed, chest to knees." },
        { kind: "mobility", name: "Straddle reach: middle, left, right", dose: "20s each" },
        { kind: "mobility", name: "Splits: right, left, middle", dose: lv === 1 ? "2 x 20s each" : "3 x 30s each", cue: "Square hips. Use a pillow under you." },
        bridge,
        { kind: "mobility", name: "Child's pose + cobra", dose: "20s each" },
      ] },
    ],
  };
}

function handstand(w: number, lv: Level, test: string | null): Session {
  const items: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Bunny hops: hands down, kick hips up high", dose: "3 x 5" },
          { kind: "skill", name: "Wall walk: feet up the wall, hands walk in", dose: "3 reps, as far as you're strong", cue: "Tight tummy, look at your hands." },
          { kind: "skill", name: "Cartwheel on a line", dose: "5 each side", cue: "Hand, hand, foot, foot." },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Chest-to-wall handstand", dose: "3 x 10-15s", cue: "Squeeze legs, point toes, push tall through shoulders." },
            { kind: "skill", name: "Kick up to the wall", dose: "3 x 5", cue: "Lunge, reach long, kick with a straight leg." },
            { kind: "skill", name: "Cartwheel on a line, both sides", dose: "5 each side" },
          ]
        : [
            { kind: "skill", name: "Kick to handstand, parent spots", dose: "6 reps", cue: "Find balance with your fingers." },
            { kind: "skill", name: "Handstand forward roll onto a mat, parent spots", dose: "4 reps", cue: "Chin to chest as you roll." },
            { kind: "skill", name: "Round-off on grass", dose: "5 reps", cue: "Snap the feet together and land facing back." },
          ];
  const blocks: Block[] = [warmup];
  if (test)
    blocks.push({
      title: `Test · ${test}`,
      note: "Fresh, warm, best try counts.",
      items: [
        { kind: "skill", name: "Wall handstand hold", dose: "2 tries", test: "handstand" },
        { kind: "core", name: "Hollow hold", dose: "1 try", test: "hollow" },
        { kind: "mobility", name: "Right split: gap from hips to floor", dose: "Measure", cue: "Smaller is better.", test: "splitgap" },
        { kind: "skill", name: "Bridge hold", dose: "1 try", test: "bridge" },
      ],
    });
  blocks.push(
    { title: "Upside down", items },
    { title: "Shapes", items: [
      { kind: "core", name: "Hollow hold", dose: "3 x 10s", cue: "Banana. Arms by your ears." },
      { kind: "core", name: "Arch hold (superman)", dose: "3 x 10s" },
    ] },
  );
  return {
    key: `${KEY}-w${w}-b`,
    day: "Thu",
    title: test ? "Test day" : "Handstand Lab",
    focus: test ? "Show what you can do." : "Strong straight handstands.",
    minutes: test ? 25 : 20,
    blocks,
  };
}

function power(w: number, lv: Level): Session {
  const skills: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Forward roll on a mat or bed", dose: "5 reps", cue: "Chin tucked, roll on your back, not your head." },
          { kind: "skill", name: "Backward roll down a cushion slope", dose: "5 reps", cue: "Hands by your ears, push the floor." },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Forward roll to stand, no hands", dose: "5 reps" },
            { kind: "skill", name: "Lunge to cartwheel to lunge", dose: "5 each side" },
          ]
        : [
            { kind: "skill", name: "Hurdle step into round-off", dose: "5 reps", cue: "Skip, reach, kick." },
            { kind: "skill", name: "Backward roll to push-up position", dose: "5 reps" },
          ];
  return {
    key: `${KEY}-w${w}-c`,
    day: "Sat",
    title: "Power + Tricks",
    focus: "Jumps, landings and rolls.",
    minutes: 20,
    blocks: [
      warmup,
      { title: "Jumps", items: [
        { kind: "plyo", name: "Straight jump and stick", dose: "3 x 5", cue: "Arms up, land soft, freeze like a statue." },
        { kind: "plyo", name: lv === 1 ? "Star jumps" : "Tuck jumps", dose: "3 x 5" },
        { kind: "plyo", name: "Jump rope", dose: lv === 3 ? "3 x 45s" : "3 x 30s" },
      ] },
      { title: "Tricks", items: skills },
      { title: "Core", items: [
        { kind: "core", name: lv === 1 ? "Tuck-ups" : "V-sit hold", dose: lv === 1 ? "3 x 8" : "3 x 10s" },
      ] },
    ],
  };
}

const LEVELS = ["", "Bronze", "Silver", "Gold"];
function week(n: number): Week {
  const lv: Level = n <= 4 ? 1 : n <= 8 ? 2 : 3;
  const test = n === 1 ? "first marks" : n === 5 || n === 9 ? `level ${lv}` : n === 12 ? "final" : null;
  return {
    n,
    phase: LEVELS[lv],
    theme: test ? "Test week. Thursday." : ["", "Shapes and stretches.", "Handstands on the wall.", "Kick up and round-off."][lv],
    sessions: [flex(n, lv), handstand(n, lv, test), power(n, lv)],
  };
}

export const goldieTumble: Program = {
  key: KEY,
  athlete: "goldie",
  title: "Tumble Strong",
  sport: "Tumbling",
  pillar: "vitality",
  tagline: "Stretch, flip, stick it.",
  summary:
    "Three 20-minute sessions a week for a 7-year-old tumbler: one flexibility day, one handstand day, one jumps-and-rolls day. Everything is safe on grass, carpet or a mat. Anything upside down with rotation is done with a parent spotting, and home skills stop at the round-off. Back handsprings belong in the gym with a coach.",
  principles: [
    "Always warm up before stretching.",
    "Straight arms, pointed toes, tight tummy: good shapes first, tricks second.",
    "Spot every handstand roll and kick-up in level 3.",
    "No back handsprings or flips at home.",
    "Short sessions, lots of praise for good form.",
  ],
  phases: [
    { name: "Bronze", weeks: "Weeks 1-4", goal: "Bridge, cartwheel on a line, hollow shape." },
    { name: "Silver", weeks: "Weeks 5-8", goal: "Wall handstand, kick-ups, deeper splits." },
    { name: "Gold", weeks: "Weeks 9-12", goal: "Kick to handstand, round-off on grass." },
  ],
  metrics: [
    { key: "handstand", label: "Wall handstand", unit: "s", how: "Chest to wall, until feet come down." },
    { key: "hollow", label: "Hollow hold", unit: "s", how: "Until the low back lifts." },
    { key: "splitgap", label: "Split gap", unit: "in", lowerIsBetter: true, how: "Right split, hips to floor." },
    { key: "bridge", label: "Bridge hold", unit: "s", how: "Straight arms." },
  ],
  effortScale: "kid",
  followAlong: true,
  levels: [
    { name: "Bronze", fromWeek: 1 },
    { name: "Silver", fromWeek: 5 },
    { name: "Gold", fromWeek: 9 },
  ],
  weeks: Array.from({ length: 12 }, (_, i) => week(i + 1)),
  covers: { plan: /\b(stretch|tumbl)/i },
};
