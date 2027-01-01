"use client";

import Link from "next/link";
import { useState } from "react";
import { COLORS, dinoName, SPECIES_INFO, type Dino } from "@/lib/games/dinos";
import { DinoArt, EggArt, ShellHalf } from "@/components/games/dino-art";
import { Confetti, say, sound } from "@/components/games/kit";

/** The hatch: three taps crack the egg, the top flies off and today's dinosaur pops out. */
export function Hatch({ dino, href, onClose }: { dino: Dino; href: string; onClose: () => void }) {
  const [taps, setTaps] = useState(0);
  const out = taps >= 3;
  const spot = COLORS[dino.color];

  function tap() {
    if (out) return;
    sound.crack();
    if (taps + 1 >= 3) {
      setTimeout(() => {
        sound.roar();
        sound.good();
        say(`You hatched ${/^[aeiou]/i.test(SPECIES_INFO[dino.species].say) ? "an" : "a"} ${SPECIES_INFO[dino.species].say}!`);
      }, 250);
    }
    setTaps(taps + 1);
  }

  return (
    <div className="fixed inset-0 z-[90] flex touch-none select-none flex-col items-center justify-center gap-3 overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#2f6b2f,#1a4224_62%)] px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(24px,env(safe-area-inset-top))] text-center text-white" role="dialog" aria-label="Your egg is hatching">
      {out && <Confetti count={80} />}
      <p className="display text-[18px] uppercase tracking-[0.14em] text-[#ff9f45] md:text-[22px]">All done!</p>
      <button onClick={tap} aria-label="Tap the egg" className="relative aspect-[4/5] h-[40dvh] max-h-[520px] flex-none md:h-[46dvh]">
        <span aria-hidden className="game-glow absolute inset-[4%] rounded-full bg-[radial-gradient(#fff6b0aa,transparent_68%)]" />
        {out ? (
          <>
            <DinoArt species={dino.species} color={dino.color} className="game-pop absolute left-[6%] top-[14%] z-10 w-[88%]" />
            <ShellHalf top spot={spot} className="game-shell-off absolute left-[10%] top-0 h-full w-[80%]" />
            <ShellHalf top={false} spot={spot} className="absolute left-[10%] top-[26%] z-20 h-full w-[80%]" />
          </>
        ) : (
          <span key={taps} className={`absolute inset-0 block ${taps ? "game-shake" : ""}`}>
            <span className="game-wobble block h-full" style={{ ["--wob" as string]: `${7 + taps * 4}deg`, ["--wob-time" as string]: `${0.9 - taps * 0.2}s` }}>
              <EggArt spot={spot} cracks={taps} className="mx-auto h-full" />
            </span>
          </span>
        )}
      </button>
      {out ? (
        <>
          <h2 className="display game-pop mt-[5dvh] text-[30px] md:text-[52px]">You hatched {/^[aeiou]/i.test(dinoName(dino)) ? "an" : "a"} {dinoName(dino)}!</h2>
          <div className="mt-2 flex w-full max-w-[560px] flex-col gap-3 sm:flex-row">
            <Link href={href} onClick={onClose} className="display grid h-[72px] flex-none place-items-center rounded-[22px] bg-[#ff9f45] sm:flex-1 text-[24px] text-[#2c1600] active:scale-[0.97]">Let&apos;s play!</Link>
            <button onClick={onClose} className="display h-[60px] flex-none rounded-[22px] bg-white/15 text-[22px] sm:h-[72px] sm:flex-1 active:scale-[0.97]">Later</button>
          </div>
        </>
      ) : (
        <h2 className="display text-[34px] md:text-[52px]">{taps === 0 ? "Tap the egg!" : taps === 1 ? "It's cracking!" : "One more!"}</h2>
      )}
    </div>
  );
}
