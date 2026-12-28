"use client";

import { useState } from "react";
import { SPECIES, SPECIES_INFO, shuffled, type Dino } from "@/lib/games/dinos";
import { DinoArt } from "./dino-art";
import { CHEERS, GameFrame, pick, Prompt, say, sound, type BoardProps, type GameProps } from "./kit";

// A = first dino, B = second, C = third. Later levels use longer and trickier repeats.
const PATTERNS = [["AB"], ["AB", "AAB"], ["AAB", "ABB", "ABC"], ["ABC", "AABB"], ["AABB", "ABAC", "ABBC"], ["ABAC", "ABBC", "AABC"]];

function Board({ level, done }: BoardProps) {
  const [{ row, answer, choices }] = useState(() => {
    // Three different kinds in three different colors, so they're easy to tell apart.
    const kinds = shuffled(SPECIES).slice(0, 3);
    const used: string[] = [];
    const dinos: Dino[] = kinds.map((species) => {
      const color = SPECIES_INFO[species].colors.find((c) => !used.includes(c)) ?? SPECIES_INFO[species].colors[0];
      used.push(color);
      return { id: `${species}-${color}`, species, color };
    });
    const pattern = pick(PATTERNS[level]);
    const shown = Math.max(4, Math.min(7, pattern.length * 2 - 1 + Math.floor(Math.random() * 2)));
    const at = (i: number) => dinos["ABC".indexOf(pattern[i % pattern.length])];
    return { row: Array.from({ length: shown }, (_, i) => at(i)), answer: at(shown), choices: shuffled(dinos) };
  });
  const [wrong, setWrong] = useState<string | null>(null);
  const [right, setRight] = useState(false);

  function choose(d: Dino) {
    if (right) return;
    if (d.id === answer.id) {
      setRight(true);
      sound.good();
      say(`${pick(CHEERS)} ${SPECIES_INFO[d.species].say} comes next.`);
      setTimeout(done, 1900);
    } else {
      sound.oops();
      setWrong(d.id);
      say("Look again. What comes next?");
      setTimeout(() => setWrong(null), 500);
    }
  }
  const cell = "aspect-square w-[clamp(60px,min(12vw,17dvh),150px)] rounded-[20px] p-[1.2%]";

  return (
    <>
      <Prompt text="What comes next?" />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-evenly gap-4 p-4">
        <div className="flex max-w-full flex-wrap items-center justify-center gap-2 md:gap-3">
          {row.map((d, i) => (
            <div key={i} className={`${cell} grid place-items-center border border-line bg-card`}>
              <DinoArt species={d.species} color={d.color} className="w-full" />
            </div>
          ))}
          <div className={`${cell} display grid place-items-center border-[3px] text-[clamp(30px,7vmin,64px)] ${right ? "border-[var(--wos-done)] bg-card" : "border-dashed border-volt bg-[color-mix(in_srgb,var(--color-volt)_14%,var(--wos-card))] text-[#df6420]"}`}>
            {right ? <DinoArt species={answer.species} color={answer.color} className="game-pop w-full" /> : "?"}
          </div>
        </div>
        <div className="flex justify-center gap-3 md:gap-6">
          {choices.map((d) => (
            <button
              key={d.id}
              onClick={() => choose(d)}
              aria-label={SPECIES_INFO[d.species].name}
              className={`aspect-square w-[clamp(92px,min(26vw,24dvh),220px)] rounded-[28px] border-[3px] bg-card p-[2%] transition ${right && d.id === answer.id ? "scale-105 border-[var(--wos-done)]" : "border-line active:scale-95"} ${wrong === d.id ? "game-shake" : ""}`}
            >
              <DinoArt species={d.species} color={d.color} className="w-full" />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export default function Next(props: GameProps) {
  return <GameFrame {...props} id="next" title="What's Next?" rounds={5}>{(p) => <Board {...p} />}</GameFrame>;
}
