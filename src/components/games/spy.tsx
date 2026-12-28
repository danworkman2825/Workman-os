"use client";

import { useState } from "react";
import { COLORS, SPECIES, SPECIES_INFO, shuffled, type ColorName, type Species } from "@/lib/games/dinos";
import { BoneArt, DinoArt, EggArt, FlowerArt, LeafArt, PalmArt, RockArt, VolcanoArt } from "./dino-art";
import { CHEERS, GameFrame, NUMBER_WORDS, pick, Prompt, say, sound, useLandscape, type BoardProps, type GameProps } from "./kit";

type Thing = { id: number; kind: "dino" | "egg" | "volcano" | "palm" | "flower" | "bone" | "rock" | "leaf"; label: string; color?: ColorName; letter: string; species?: Species; n?: number; size: number; dx: number; dy: number };
type Clue = { text: string; match: (t: Thing) => boolean; need: number };

const a = (word: string) => (/^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`);

function scene(level: number) {
  let id = 0;
  const make = (t: Omit<Thing, "id" | "dx" | "dy">): Thing => ({ ...t, id: id++, dx: Math.random() * 0.36 - 0.18, dy: Math.random() * 0.3 - 0.15 });
  const used: ColorName[] = [];
  const dinos = shuffled(SPECIES).slice(0, level < 1 ? 3 : 4).map((species) => {
    const color = shuffled(SPECIES_INFO[species].colors).find((c) => !used.includes(c)) ?? SPECIES_INFO[species].colors[0];
    used.push(color);
    return make({ kind: "dino", species, color, label: `${a(color)} ${SPECIES_INFO[species].say}`, letter: SPECIES_INFO[species].name[0], size: 1 });
  });
  const eggs = Array.from({ length: level < 2 ? 1 : 2 + Math.floor(Math.random() * 3) }, () => make({ kind: "egg", label: "an egg", letter: "E", size: 0.55 }));
  const flowers = shuffled<ColorName>(["red", "yellow", "purple", "blue"]).slice(0, 2).map((color) => make({ kind: "flower", color, label: `a ${color} flower`, letter: "F", size: 0.6 }));
  const rocks = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, level < 2 ? 0 : 2).map((n) => make({ kind: "rock", n, label: `a rock with the number ${n}`, letter: "R", size: 0.72 }));
  const rest = [
    make({ kind: "volcano", label: "a volcano", letter: "V", size: 1 }),
    make({ kind: "palm", label: "a palm tree", letter: "P", size: 0.8 }),
    make({ kind: "bone", label: "a bone", letter: "B", size: 0.7 }),
    make({ kind: "leaf", color: "green", label: "a leaf", letter: "L", size: 0.55 }),
  ];
  const things = shuffled([...dinos, ...eggs, ...flowers, ...rocks, ...rest]).slice(0, 15);

  // The clue. Harder levels add colors, then numbers and counting, then first letters.
  const kinds: ("kind" | "color" | "both" | "number" | "count" | "letter")[] = ["kind"];
  if (level >= 1) kinds.push("color", "kind");
  if (level >= 2) kinds.push("both", "number", "count");
  if (level >= 4) kinds.push("letter", "letter");
  const type = pick(kinds);
  const target = pick(things);
  let clue: Clue;
  const colored = things.filter((t) => t.color);
  const eggCount = things.filter((t) => t.kind === "egg").length;
  const rock = things.find((t) => t.kind === "rock");
  if (type === "color" && colored.length) {
    const color = pick(colored).color!;
    clue = { text: `I spy something ${color}`, match: (t) => t.color === color, need: 1 };
  } else if (type === "both" && things.some((t) => t.kind === "flower")) {
    const f = pick(things.filter((t) => t.kind === "flower"));
    clue = { text: `I spy ${f.label}`, match: (t) => t.id === f.id, need: 1 };
  } else if (type === "number" && rock) {
    clue = { text: `I spy the number ${rock.n}`, match: (t) => t.id === rock.id, need: 1 };
  } else if (type === "count" && eggCount > 1) {
    clue = { text: `I spy ${NUMBER_WORDS[eggCount]} eggs. Tap them all!`, match: (t) => t.kind === "egg", need: eggCount };
  } else if (type === "letter") {
    clue = { text: `I spy something that starts with ${target.letter}`, match: (t) => t.letter === target.letter, need: 1 };
  } else if (target.kind === "rock") {
    clue = { text: `I spy the number ${target.n}`, match: (t) => t.id === target.id, need: 1 };
  } else if (target.kind === "dino") {
    clue = { text: `I spy ${SPECIES_INFO[target.species!].clue}`, match: (t) => t.id === target.id, need: 1 };
  } else {
    clue = { text: `I spy ${target.label.replace(/^(an?) (red|yellow|purple|blue) /, "a ")}`, match: (t) => t.kind === target.kind, need: 1 };
  }
  return { things, clue };
}

function Art({ t }: { t: Thing }) {
  switch (t.kind) {
    case "dino": return <DinoArt species={t.species!} color={t.color!} flip={t.id % 2 === 0} className="w-full" />;
    case "egg": return <EggArt spot={COLORS[(["orange", "purple", "blue", "red"] as const)[t.id % 4]]} className="w-full" />;
    case "volcano": return <VolcanoArt className="w-full" />;
    case "palm": return <PalmArt className="w-full" />;
    case "flower": return <FlowerArt color={COLORS[t.color!]} className="w-full" />;
    case "bone": return <BoneArt className="w-full" />;
    case "rock": return <RockArt n={t.n!} className="w-full" />;
    case "leaf": return <LeafArt className="w-full" />;
  }
}

function Board({ level, done }: BoardProps) {
  const [{ things, clue }] = useState(() => scene(level));
  const [found, setFound] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const [misses, setMisses] = useState(0);
  const landscape = useLandscape();
  const cols = landscape ? 5 : 3;
  const rows = Math.ceil(things.length / cols);

  function tap(t: Thing) {
    if (found.length >= clue.need || found.includes(t.id)) return;
    if (!clue.match(t)) {
      sound.oops();
      setWrong(t.id);
      setMisses(misses + 1);
      say(`That's ${t.label}. Keep looking!`);
      setTimeout(() => setWrong(null), 450);
      return;
    }
    sound.good();
    const all = [...found, t.id];
    setFound(all);
    if (all.length >= clue.need) {
      say(`${pick(CHEERS)} You found ${clue.need > 1 ? `all ${NUMBER_WORDS[clue.need]} eggs` : t.label}!`);
      setTimeout(done, 2000);
    } else say(NUMBER_WORDS[all.length]);
  }

  return (
    <>
      <Prompt text={clue.text} />
      <div className="relative m-3 min-h-0 flex-1 overflow-hidden rounded-[26px] border border-line bg-[linear-gradient(#bfe3f5_0%,#e6f4d8_46%,#b9dd8a_46%,#8fc65f_100%)] md:m-5">
        <div aria-hidden className="absolute right-[6%] top-[5%] aspect-square w-[11vmin] rounded-full bg-[#ffe27a] shadow-[0_0_40px_#ffe27a]" />
        {things.map((t, i) => {
          const col = i % cols, row = Math.floor(i / cols);
          const isFound = found.includes(t.id);
          const hint = misses >= 2 && !isFound && clue.match(t);
          return (
            <button
              key={t.id}
              onClick={() => tap(t)}
              aria-label={t.label}
              className={`absolute -translate-x-1/2 -translate-y-1/2 ${wrong === t.id ? "game-shake" : ""}`}
              style={{ left: `${((col + 0.5 + t.dx) / cols) * 100}%`, top: `${((row + 0.56 + t.dy) / rows) * 100}%`, width: `min(${(84 / cols) * t.size}%, ${(58 / rows) * t.size * (t.kind === "palm" || t.kind === "flower" ? 0.8 : 1.15)}dvh)`, minWidth: 52 }}
            >
              <span className={`block ${hint ? "game-hint" : ""} ${isFound ? "game-pop" : ""}`}><Art t={t} /></span>
              {isFound && <span aria-hidden className="absolute -inset-[8%] rounded-full border-[5px] border-volt" />}
            </button>
          );
        })}
      </div>
    </>
  );
}

export default function Spy(props: GameProps) {
  return <GameFrame {...props} id="spy" title="I Spy" rounds={5}>{(p) => <Board {...p} />}</GameFrame>;
}
