"use client";

import { useState } from "react";
import { SPECIES, SPECIES_INFO, shuffled, type Dino } from "@/lib/games/dinos";
import { DinoArt } from "./dino-art";
import { GameFrame, Prompt, say, sound, useLandscape, type BoardProps, type GameProps } from "./kit";

const PAIRS = [3, 4, 6, 6, 8, 8];

function Board({ level, done }: BoardProps) {
  const pairs = PAIRS[level];
  const [cards] = useState(() => {
    // One of each kind, so two cards never look nearly the same.
    const dinos: Dino[] = shuffled(SPECIES).slice(0, pairs).map((species) => {
      const color = shuffled(SPECIES_INFO[species].colors)[0];
      return { id: `${species}-${color}`, species, color };
    });
    return shuffled([...dinos, ...dinos]);
  });
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const landscape = useLandscape();
  const cols = pairs === 3 ? 3 : pairs === 8 && landscape ? 8 : pairs === 6 && landscape ? 6 : 4;
  const rows = Math.ceil(cards.length / cols);

  function tap(i: number) {
    if (open.length === 2 || open.includes(i) || matched.includes(i)) return;
    sound.tap();
    if (open.length === 0) return setOpen([i]);
    const j = open[0];
    setOpen([j, i]);
    if (cards[i].id === cards[j].id) {
      sound.good();
      say(SPECIES_INFO[cards[i].species].say);
      const all = [...matched, i, j];
      setTimeout(() => {
        setMatched(all);
        setOpen([]);
        if (all.length === cards.length) setTimeout(done, 900);
      }, 600);
    } else setTimeout(() => setOpen([]), 1100);
  }

  return (
    <>
      <Prompt text="Find the two that match" speak="Tap the cards. Find the two that match." />
      <div className="grid min-h-0 flex-1 place-content-center p-4">
        <div className="grid gap-2.5 md:gap-4" style={{ gridTemplateColumns: `repeat(${cols}, min(calc((100vw - 32px) / ${cols} - 14px), calc((100dvh - 240px) / ${rows} * 0.8 - 14px), 190px))` }}>
          {cards.map((c, i) => {
            const up = open.includes(i) || matched.includes(i);
            return (
              <button key={i} onClick={() => tap(i)} aria-label={up ? SPECIES_INFO[c.species].name : "Hidden card"} className="relative aspect-[4/5] [perspective:800px]">
                <span className={`absolute inset-0 transition-transform duration-300 [transform-style:preserve-3d] ${up ? "[transform:rotateY(180deg)]" : ""}`}>
                  <span className="display absolute inset-0 grid place-items-center rounded-[18px] bg-pine text-[clamp(28px,6vmin,56px)] text-volt [backface-visibility:hidden]">?</span>
                  <span className={`absolute inset-0 grid place-items-center rounded-[18px] border-[3px] bg-card p-[8%] [backface-visibility:hidden] [transform:rotateY(180deg)] ${matched.includes(i) ? "border-[var(--wos-done)]" : "border-line"}`}>
                    <DinoArt species={c.species} color={c.color} className="w-full" />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

export default function Match(props: GameProps) {
  return <GameFrame {...props} id="match" title="Dino Match" rounds={1}>{(p) => <Board {...p} />}</GameFrame>;
}
