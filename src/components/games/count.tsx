"use client";

import { useState } from "react";
import { COLORS, shuffled } from "@/lib/games/dinos";
import { EggArt, NEST } from "./dino-art";
import { CHEERS, GameFrame, NUMBER_WORDS, pick, Prompt, say, sound, type BoardProps, type GameProps } from "./kit";

const MAX = [5, 5, 7, 10, 10, 10];
const SPOTS = Object.values(COLORS);

function Board({ level, done }: BoardProps) {
  const [{ n, choices, spots }] = useState(() => {
    const max = MAX[level];
    const n = 1 + Math.floor(Math.random() * max);
    const near = shuffled([n - 2, n - 1, n + 1, n + 2].filter((x) => x >= 1 && x <= max + 1)).slice(0, 2);
    return { n, choices: shuffled([n, ...near]), spots: Array.from({ length: n }, () => pick(SPOTS)) };
  });
  const [counted, setCounted] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const [right, setRight] = useState(false);

  function count(i: number) {
    if (counted.includes(i) || right) return;
    sound.tap();
    say(NUMBER_WORDS[counted.length + 1]);
    setCounted([...counted, i]);
  }
  function answer(c: number) {
    if (right) return;
    if (c === n) {
      setRight(true);
      sound.good();
      say(`${pick(CHEERS)} ${NUMBER_WORDS[n]} ${n === 1 ? "egg" : "eggs"}.`);
      setTimeout(done, 1700);
    } else {
      sound.oops();
      setWrong(c);
      setCounted([]);
      say("Let's count again. Tap each egg.");
      setTimeout(() => setWrong(null), 500);
    }
  }

  return (
    <>
      <Prompt text="How many eggs?" speak="How many eggs are in the nest? Tap each egg to count." />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-evenly gap-3 p-4 landscape:flex-row landscape:gap-8 landscape:px-8">
        <div className="relative w-full max-w-[640px] landscape:flex-1">
          <div className="relative z-10 flex flex-wrap items-end justify-center gap-x-[2%] gap-y-1 px-[6%] pb-[7%]">
            {spots.map((spot, i) => {
              const at = counted.indexOf(i);
              return (
                <button key={i} onClick={() => count(i)} aria-label="Egg" className={`relative w-[17%] min-w-[52px] ${at >= 0 ? "-translate-y-2" : ""} transition-transform`}>
                  <EggArt spot={spot} className="w-full" />
                  {at >= 0 && <span className="display game-pop absolute left-1/2 top-[38%] grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-pine text-[18px] text-white md:h-11 md:w-11 md:text-[22px]">{at + 1}</span>}
                </button>
              );
            })}
          </div>
          <div aria-hidden className="absolute inset-x-0 -bottom-[18px] h-[96px] bg-[length:100%_100%] bg-no-repeat md:-bottom-[26px] md:h-[136px]" style={{ backgroundImage: NEST }} />
        </div>
        <div className="grid w-full max-w-[560px] grid-cols-3 gap-3 landscape:w-auto landscape:grid-cols-1 landscape:gap-4">
          {choices.map((c) => (
            <button
              key={c}
              onClick={() => answer(c)}
              className={`display h-[92px] rounded-[26px] border-[3px] text-[52px] transition landscape:w-[min(24vw,200px)] md:h-[120px] md:text-[68px] ${
                right && c === n ? "scale-105 border-[var(--wos-done)] bg-[var(--wos-done)] text-white" : "border-line bg-card active:scale-95"
              } ${wrong === c ? "game-shake" : ""}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

export default function Count(props: GameProps) {
  return <GameFrame {...props} id="count" title="Count the Eggs" rounds={5}>{(p) => <Board {...p} />}</GameFrame>;
}
