import type { Item, Program, Session, Week } from "../types";

// Rome, 4. Fundamental movement through play: run, jump, hop, balance, throw, catch, kick.
// 10-15 minutes, three times a week, with a grown-up or big sibling. No reps to count, just games.

const KEY = "rome-play-lab";
type Level = 1 | 2 | 3;

function animals(w: number, lv: Level): Session {
  const items: Item[] = [
    { kind: "game", name: "Bear walk across the room", dose: "2 times", cue: "Hands and feet, bottom up high." },
    { kind: "game", name: "Frog jumps", dose: "5 jumps, 2 times" },
    { kind: "game", name: "Crab walk", dose: "2 times" },
    { kind: "game", name: "Bunny hops", dose: "10 hops" },
    { kind: "skill", name: "Flamingo: stand on one foot", dose: lv === 1 ? "Count to 5, each foot" : lv === 2 ? "Count to 10, each foot" : "Count to 10 with eyes closed", test: lv === 3 ? "balance" : undefined },
    { kind: "game", name: "Inchworm walk", dose: "2 times" },
  ];
  return { key: `${KEY}-w${w}-a`, day: "Mon", title: "Animal Day", focus: "Crawl, hop and balance like animals.", minutes: 12, blocks: [{ title: "Animals", items }] };
}

function ball(w: number, lv: Level): Session {
  const items: Item[] =
    lv === 1
      ? [
          { kind: "skill", name: "Roll a big ball back and forth", dose: "10 rolls" },
          { kind: "skill", name: "Catch a big ball with two hands", dose: "10 tries", cue: "Arms out, hug it in.", test: "catches" },
          { kind: "skill", name: "Kick the ball into a goal (a box works)", dose: "10 kicks" },
        ]
      : lv === 2
        ? [
            { kind: "skill", name: "Toss and catch a smaller ball", dose: "10 tries", test: "catches" },
            { kind: "skill", name: "Throw overhand at a target", dose: "10 throws", cue: "Point at the target, step with the opposite foot." },
            { kind: "skill", name: "Dribble the soccer ball to the cone and back", dose: "4 times" },
          ]
        : [
            { kind: "skill", name: "Catch a bounced ball", dose: "10 tries", test: "catches" },
            { kind: "skill", name: "Throw overhand far", dose: "10 throws" },
            { kind: "skill", name: "Kick a rolling ball", dose: "10 kicks", cue: "Step next to the ball, kick with your laces." },
          ];
  return { key: `${KEY}-w${w}-b`, day: "Wed", title: "Ball Day", focus: "Throw, catch and kick.", minutes: 12, blocks: [{ title: "Ball games", items }] };
}

function ninja(w: number, lv: Level): Session {
  const items: Item[] = [
    { kind: "game", name: "Obstacle course: over a pillow, under a chair, along a tape line", dose: "3 laps" },
    { kind: "plyo", name: "Jump off the bottom step and freeze like a ninja", dose: "5 jumps", cue: "Land on two feet, bend your knees, quiet." },
    { kind: "plyo", name: "Hop on one foot", dose: lv === 1 ? "As many as you can" : "Each foot", test: "hops" },
    { kind: "sprint", name: "Race to the wall and back", dose: "3 races" },
    { kind: "game", name: "Freeze dance", dose: "1 song" },
  ];
  return { key: `${KEY}-w${w}-c`, day: "Fri", title: "Ninja Course", focus: "Jump, land, hop and race.", minutes: 15, blocks: [{ title: "Ninja", items }] };
}

const LEVELS = ["", "Cub", "Scout", "Ninja"];
function week(n: number): Week {
  const lv: Level = n <= 4 ? 1 : n <= 8 ? 2 : 3;
  return { n, phase: LEVELS[lv], theme: ["", "Learn the games.", "Smaller balls, longer balance.", "Eyes closed and bounced balls."][lv], sessions: [animals(n, lv), ball(n, lv), ninja(n, lv)] };
}

export const romePlayLab: Program = {
  key: KEY,
  athlete: "rome",
  title: "Play Lab",
  sport: "Movement play",
  pillar: "vitality",
  tagline: "Crawl, jump, throw, catch.",
  summary:
    "Short play sessions for a 4-year-old that build the basics every sport sits on: balance, hopping, landing, throwing, catching and kicking. A grown-up or big sibling plays along. There's nothing to push here; the goal is that he loves moving.",
  principles: [
    "Play with him. Little kids copy.",
    "Stop while it's still fun.",
    "Cheer the try, not just the catch.",
  ],
  phases: [
    { name: "Cub", weeks: "Weeks 1-4", goal: "Big ball, two-foot jumps, count-to-5 balance." },
    { name: "Scout", weeks: "Weeks 5-8", goal: "Smaller ball, overhand throw, hop on each foot." },
    { name: "Ninja", weeks: "Weeks 9-12", goal: "Bounced catches, eyes-closed balance, kick a rolling ball." },
  ],
  metrics: [
    { key: "catches", label: "Catches", unit: "count", how: "Out of 10 tries." },
    { key: "hops", label: "One-foot hops", unit: "count", how: "In a row, best foot." },
    { key: "balance", label: "One-foot balance", unit: "s", how: "Eyes closed." },
  ],
  effortScale: "kid",
  followAlong: true,
  levels: [
    { name: "Cub", fromWeek: 1 },
    { name: "Scout", fromWeek: 5 },
    { name: "Ninja", fromWeek: 9 },
  ],
  weeks: Array.from({ length: 12 }, (_, i) => week(i + 1)),
};
