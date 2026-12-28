"use client";

import { useRef, useState } from "react";
import { SPECIES, SPECIES_INFO, shuffled, type Dino, type Species } from "@/lib/games/dinos";
import { DinoArt } from "./dino-art";
import { Draggable, GameFrame, inside, Prompt, say, sound, type BoardProps, type GameProps } from "./kit";

const PIECES = [3, 3, 4, 4, 5, 6];

function Board({ level, done }: BoardProps) {
  const [{ dinos, shadows }] = useState(() => {
    const dinos: Dino[] = shuffled(SPECIES).slice(0, PIECES[level]).map((species) => {
      const color = shuffled(SPECIES_INFO[species].colors)[0];
      return { id: `${species}-${color}`, species, color };
    });
    return { dinos, shadows: shuffled(dinos) };
  });
  const [placed, setPlaced] = useState<Species[]>([]);
  const [miss, setMiss] = useState<Species | null>(null);
  const spots = useRef(new Map<Species, HTMLDivElement>());
  const size = { width: `min(calc((100vw - 40px) / ${dinos.length} - 12px), 26dvh, 230px)` };

  function drop(d: Dino, x: number, y: number) {
    if (inside(spots.current.get(d.species) ?? null, x, y, 8)) {
      sound.good();
      say(SPECIES_INFO[d.species].say);
      const all = [...placed, d.species];
      setPlaced(all);
      if (all.length === dinos.length) setTimeout(done, 1300);
      return true;
    }
    const other = shadows.find((s) => !placed.includes(s.species) && inside(spots.current.get(s.species) ?? null, x, y, 0));
    if (other) {
      sound.oops();
      setMiss(other.species);
      setTimeout(() => setMiss(null), 450);
    }
    return false;
  }

  return (
    <>
      <Prompt text="Drag each dino to its shadow" />
      <div className="flex min-h-0 flex-1 flex-col justify-evenly p-4">
        <div className="flex justify-center gap-3">
          {shadows.map((s) => {
            const here = placed.includes(s.species);
            return (
              <div
                key={s.id}
                ref={(el) => { if (el) spots.current.set(s.species, el); }}
                style={size}
                className={`grid aspect-[6/5] place-items-center rounded-[22px] border-[3px] p-[1.5%] ${here ? "border-volt bg-card" : "border-dashed border-ring bg-soft"} ${miss === s.species ? "game-shake" : ""}`}
              >
                <DinoArt species={s.species} color={s.color} shadow={!here} className={`w-full ${here ? "game-pop" : ""}`} />
              </div>
            );
          })}
        </div>
        <div className="flex justify-center gap-3">
          {dinos.map((d) => (
            <div key={d.id} style={size} className="aspect-[6/5]">
              {!placed.includes(d.species) && (
                <Draggable onDrop={(x, y) => drop(d, x, y)}>
                  <DinoArt species={d.species} color={d.color} className="w-full" />
                </Draggable>
              )}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default function Shadow(props: GameProps) {
  return <GameFrame {...props} id="shadow" title="Shadow Match" rounds={3}>{(p) => <Board {...p} />}</GameFrame>;
}
