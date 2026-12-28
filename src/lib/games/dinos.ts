import type { Person } from "../types";

/** The dinosaurs a kid can hatch: eight kinds in three colors each. Shared by server and client. */
export const SPECIES = ["bronto", "rex", "stego", "tri", "ptero", "anky", "spino", "para"] as const;
export type Species = (typeof SPECIES)[number];

export const COLORS = { green: "#5fae3b", orange: "#ff9f45", purple: "#8d6bd1", blue: "#3d8fd6", red: "#e0664f", yellow: "#f2c230" } as const;
export type ColorName = keyof typeof COLORS;

export const SPECIES_INFO: Record<Species, { name: string; say: string; clue: string; colors: [ColorName, ColorName, ColorName] }> = {
  bronto: { name: "Brontosaurus", say: "Brontosaurus", clue: "a dinosaur with a long neck", colors: ["green", "yellow", "blue"] },
  rex: { name: "T. rex", say: "Tyrannosaurus rex", clue: "a dinosaur with big teeth", colors: ["orange", "red", "green"] },
  stego: { name: "Stegosaurus", say: "Stegosaurus", clue: "a dinosaur with plates on its back", colors: ["blue", "purple", "orange"] },
  tri: { name: "Triceratops", say: "Triceratops", clue: "a dinosaur with three horns", colors: ["purple", "green", "red"] },
  ptero: { name: "Pterodactyl", say: "Pterodactyl", clue: "a dinosaur that can fly", colors: ["red", "blue", "yellow"] },
  anky: { name: "Ankylosaurus", say: "Ankylosaurus", clue: "a dinosaur with a club on its tail", colors: ["yellow", "orange", "purple"] },
  spino: { name: "Spinosaurus", say: "Spinosaurus", clue: "a dinosaur with a sail on its back", colors: ["green", "red", "blue"] },
  para: { name: "Parasaurolophus", say: "Parasaurolophus", clue: "a dinosaur with a crest on its head", colors: ["orange", "purple", "yellow"] },
};

export type Dino = { id: string; species: Species; color: ColorName };
export const TOTAL_DINOS = SPECIES.length * 3;

export function dinoFromId(id: string): Dino | null {
  const [species, color] = id.split("-") as [Species, ColorName];
  return SPECIES.includes(species) && color in COLORS ? { id, species, color } : null;
}
export const dinoName = (d: Dino) => SPECIES_INFO[d.species].name;

/** A small repeatable random source, so a kid's hatching order is the same every time it's worked out. */
export function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
export function shuffled<T>(list: readonly T[], rand: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The order one kid hatches in: all eight kinds first, then each again in its other colors. */
export function hatchOrder(personId: string): Dino[] {
  const rand = seeded(personId);
  const out: Dino[] = [];
  for (let c = 0; c < 3; c++)
    for (const species of shuffled(SPECIES, rand)) {
      const color = SPECIES_INFO[species].colors[c];
      out.push({ id: `${species}-${color}`, species, color });
    }
  return out;
}

/** The next dinosaur for someone who has hatched these already. Once all are home, the round starts over. */
export function nextDino(personId: string, have: string[]): Dino {
  const order = hatchOrder(personId);
  return order.find((d) => !have.includes(d.id)) ?? order[have.length % order.length];
}

/** Games and the daily egg are for the little ones. */
export const hasGames = (p: Pick<Person, "role">) => p.role === "little";

export const GAMES = [
  { id: "spy", name: "I Spy", skill: "Looking closely", tone: "#23837c" },
  { id: "match", name: "Dino Match", skill: "Memory", tone: "#df6420" },
  { id: "count", name: "Count the Eggs", skill: "Counting", tone: "#2f7a38" },
  { id: "shadow", name: "Shadow Match", skill: "Shapes", tone: "#6a4bb3" },
  { id: "next", name: "What's Next?", skill: "Patterns", tone: "#2f6fb8" },
  { id: "feed", name: "Feed the Dinos", skill: "Sorting", tone: "#b07a06" },
] as const;
export type GameId = (typeof GAMES)[number]["id"];
