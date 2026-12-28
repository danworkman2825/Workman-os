"use client";

import Link from "next/link";
import { useState } from "react";
import { Play } from "lucide-react";
import { COLORS, dinoName, SPECIES_INFO, type Dino } from "@/lib/games/dinos";
import { DinoArt, EggArt, ShellHalf } from "@/components/games/dino-art";
import { Confetti, markSeen, NUMBER_WORDS, say, sound, useSeen } from "@/components/games/kit";

/**
 * Today's egg. It wobbles harder and cracks as the jobs get done, and hatches a new dinosaur with the last one.
 * The hatch plays once per device per day; after that the card is the way into the games.
 */
export function EggCard({ personId, today, done, total, hatched, href }: { personId: string; today: string; done: number; total: number; hatched: Dino | null; href: string }) {
  const seenKey = `wos-hatch-seen:${personId}:${today}`;
  const seen = useSeen(seenKey);
  const [closed, setClosed] = useState(false);
  const [poke, setPoke] = useState(0);
  const left = total - done;
  const part = total ? done / total : 0;

  if (hatched)
    return (
      <>
        {!seen && !closed && <Hatch dino={hatched} href={href} onClose={() => { markSeen(seenKey); setClosed(true); }} />}
        <section className="flex items-center gap-4 rounded-card border border-line bg-card p-4 md:gap-6 md:p-5">
          <DinoArt species={hatched.species} color={hatched.color} className="game-dance w-[96px] flex-none md:w-[140px]" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Hatched today</p>
            <h3 className="display mt-1 text-[22px] md:text-[28px]">{dinoName(hatched)}</h3>
            <p className="mt-1 text-[15px] text-muted">All your jobs are done. Game time!</p>
          </div>
          <Link href={href} className="display flex h-16 flex-none items-center gap-2 rounded-[20px] bg-volt px-5 text-[20px] text-onvolt active:scale-[0.97] md:h-[76px] md:px-8 md:text-[24px]">
            <Play size={24} fill="currentColor" aria-hidden /> Play
          </Link>
        </section>
      </>
    );

  return (
    <section className="flex items-center gap-4 rounded-card border border-line bg-card p-4 md:gap-6 md:p-5">
      <button
        key={poke}
        aria-label="Today's egg"
        onClick={() => {
          setPoke(poke + 1);
          sound.tap();
          say(left === 1 ? "One more job and your egg will hatch!" : `${NUMBER_WORDS[left] ?? left} more jobs and your egg will hatch!`);
        }}
        className={`w-[74px] flex-none md:w-[104px] ${poke ? "game-shake" : ""}`}
      >
        <div className="game-wobble" style={{ ["--wob" as string]: `${2 + part * 9}deg`, ["--wob-time" as string]: `${1.9 - part * 1.1}s` }}>
          <EggArt cracks={Math.min(2, Math.floor(part * 3))} className="w-full" />
        </div>
      </button>
      <div className="min-w-0 flex-1">
        <p className="eyebrow">Today&apos;s egg</p>
        <h3 className="display mt-1 text-[22px] md:text-[28px]">{left === 1 ? "1 more job and it hatches!" : `${left} more jobs and it hatches!`}</h3>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-2.5 flex-1 rounded-full ${i < done ? "bg-volt" : "bg-soft"}`} />
          ))}
        </div>
      </div>
      <Link href={href} className="flex-none rounded-btn border border-line px-3 py-2.5 text-[13px] font-bold">My dinos</Link>
    </section>
  );
}

/** The hatch: three taps crack the egg, the top flies off and today's dinosaur pops out. */
function Hatch({ dino, href, onClose }: { dino: Dino; href: string; onClose: () => void }) {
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
      <p className="display text-[18px] uppercase tracking-[0.14em] text-[#ff9f45] md:text-[22px]">All jobs done!</p>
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
