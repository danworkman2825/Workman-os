"use client";

import { useRef, useState } from "react";
import { COLORS, SPECIES, SPECIES_INFO, shuffled, type ColorName, type Species } from "@/lib/games/dinos";
import { BerryArt, DinoArt, LeafArt } from "./dino-art";
import { Draggable, GameFrame, inside, pick, Prompt, say, sound, type BoardProps, type GameProps } from "./kit";

type Bin = { key: string; species: Species; color: ColorName; scale: number; label: string };
type Food = { id: number; key: string };
const BERRY: ColorName[] = ["red", "purple", "blue", "orange", "yellow"];

function Board({ level, done }: BoardProps) {
  const bySize = level < 2;
  const [{ bins, start }] = useState(() => {
    // Only dinosaurs that come in the color asked for, and never the same kind twice.
    const walkers = SPECIES.filter((s) => s !== "ptero");
    const species = pick(walkers);
    const own = SPECIES_INFO[species].colors[0];
    const taken: Species[] = [];
    const wearing = (color: ColorName) => {
      const s = shuffled(walkers).find((w) => !taken.includes(w) && SPECIES_INFO[w].colors.includes(color)) ?? species;
      taken.push(s);
      return s;
    };
    const bins: Bin[] = bySize
      ? [
          { key: "big", species, color: own, scale: 1, label: "the big dino" },
          { key: "small", species, color: own, scale: 0.55, label: "the baby" },
        ]
      : shuffled(BERRY).slice(0, level < 3 ? 2 : 3).map((color) => ({ key: color, species: wearing(color), color, scale: 0.9, label: `the ${color} dino` }));
    const each = bySize ? (level === 0 ? 3 : 4) : 3;
    const start: Food[] = shuffled(bins.flatMap((b) => Array.from({ length: each }, () => b.key))).map((key, id) => ({ id, key }));
    return { bins, start };
  });
  const [gone, setGone] = useState<number[]>([]);
  const [ate, setAte] = useState<string | null>(null);
  const [miss, setMiss] = useState<string | null>(null);
  const spots = useRef(new Map<string, HTMLDivElement>());

  function drop(f: Food, x: number, y: number) {
    const bin = bins.find((b) => inside(spots.current.get(b.key) ?? null, x, y, 10));
    if (!bin) return false;
    if (bin.key !== f.key) {
      sound.oops();
      setMiss(bin.key);
      setTimeout(() => setMiss(null), 450);
      say(bySize ? (f.key === "big" ? "That leaf is big. Give it to the big dino." : "That leaf is small. Give it to the baby.") : `That berry is ${f.key}. Find the ${f.key} dino.`);
      return false;
    }
    sound.good();
    setAte(bin.key);
    setTimeout(() => setAte(null), 500);
    const all = [...gone, f.id];
    setGone(all);
    if (all.length === start.length) {
      say("Yum! All full. Thank you!");
      setTimeout(done, 1500);
    }
    return true;
  }

  return (
    <>
      <Prompt
        text={bySize ? "Big leaves for the big dino" : "Match the berries to the dinos"}
        speak={bySize ? "Feed the dinos. Big leaves for the big dino. Small leaves for the baby." : "Feed the dinos. Give each dino the berries that match its color."}
      />
      <div className="flex min-h-0 flex-1 flex-col justify-evenly gap-3 p-4">
        <div className="flex items-end justify-evenly gap-3">
          {bins.map((b) => (
            <div key={b.key} ref={(el) => { if (el) spots.current.set(b.key, el); }} className={`flex items-end justify-center rounded-[26px] border-[3px] border-dashed border-ring bg-soft p-2 ${miss === b.key ? "game-shake" : ""}`} style={{ width: `min(calc((100vw - 48px) / ${bins.length} - 12px), 38dvh, 340px)`, height: "min(32dvh, 290px)" }}>
              <div className={ate === b.key ? "game-pop" : ""} style={{ width: `${b.scale * 100}%` }}>
                <DinoArt species={b.species} color={b.color} className="w-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="mx-auto flex min-h-[26dvh] w-full max-w-[900px] flex-wrap items-center justify-center gap-x-[3%] gap-y-2 rounded-[26px] bg-card p-3">
          {start.map((f) => {
            const w = bySize ? (f.key === "big" ? "clamp(76px,15vmin,130px)" : "clamp(44px,8vmin,70px)") : "clamp(64px,12vmin,104px)";
            return (
              <div key={f.id} style={{ width: w }} className="aspect-square">
                {!gone.includes(f.id) && (
                  <Draggable onDrop={(x, y) => drop(f, x, y)}>
                    {/* A see-through pad keeps small pieces easy to grab. */}
                    <div className="-m-2 p-2">{bySize ? <LeafArt className="w-full" /> : <BerryArt color={COLORS[f.key as ColorName]} className="w-full" />}</div>
                  </Draggable>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

export default function Feed(props: GameProps) {
  return <GameFrame {...props} id="feed" title="Feed the Dinos" rounds={2}>{(p) => <Board {...p} />}</GameFrame>;
}
