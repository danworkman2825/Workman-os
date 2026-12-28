"use client";

import Link from "next/link";
import { useState } from "react";
import { Lock } from "lucide-react";
import { GAMES, SPECIES_INFO, TOTAL_DINOS, type Dino, type GameId } from "@/lib/games/dinos";
import { DinoArt, EggArt, LeafArt } from "@/components/games/dino-art";
import { leafKeyFor, say, sound, useStoredNumber } from "@/components/games/kit";

function GameIcon({ id }: { id: GameId }) {
  const box = "h-full w-full";
  if (id === "spy") return <span aria-hidden className={`${box} block rounded-full border-[3px] border-white bg-cover bg-center`} style={{ backgroundImage: "url(/art/spy/valley-thumb.webp)" }} />;
  if (id === "match") return <DinoArt species="rex" color="orange" className={box} />;
  if (id === "count") return <EggArt className={`${box} mx-auto`} />;
  if (id === "shadow") return <DinoArt species="tri" color="purple" className={`${box} brightness-0 invert opacity-70`} />;
  if (id === "feed") return <LeafArt className={box} />;
  return (
    <span className={`${box} flex items-center justify-end`}>
      {(["green", "yellow", "green"] as const).map((c, i) => <DinoArt key={i} species="bronto" color={c} className="w-[38%] flex-none" />)}
    </span>
  );
}

export function Valley({ personId, today, base, unlocked, left, buddy, slots }: { personId: string; today: string; base: string; unlocked: boolean; left: number; buddy: Dino | null; slots: { dino: Dino; home: boolean; isNew: boolean }[] }) {
  const leaves = useStoredNumber(leafKeyFor(personId, today));
  const [poked, setPoked] = useState<string | null>(null);
  const home = slots.filter((s) => s.home).length;

  return (
    <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-7">
      <section className="flex min-w-0 flex-col gap-3">
        {buddy && unlocked && (
          <div className="flex items-center gap-4 rounded-card bg-pine p-4 text-white md:p-5">
            <DinoArt species={buddy.species} color={buddy.color} className="game-dance w-[92px] flex-none md:w-[120px]" />
            <div className="min-w-0">
              <p className="display text-[20px] md:text-[24px]">Feed your {SPECIES_INFO[buddy.species].name}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[15px] text-white/85">
                <LeafArt className="h-5 w-5" /> {leaves === 0 ? "Win a game to earn a leaf" : `${leaves} ${leaves === 1 ? "leaf" : "leaves"} today`}
              </p>
            </div>
          </div>
        )}
        {!unlocked && (
          <Link href={base} className="flex items-center gap-3 rounded-card border border-line bg-card p-4">
            <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-soft"><Lock size={22} aria-hidden /></span>
            <span className="text-[16px] font-bold">{left} more to go and the games open. Tap to see your day.</span>
          </Link>
        )}
        <div className="grid grid-cols-2 gap-3">
          {GAMES.map((g) => {
            const tile = (
              <>
                <span className="absolute right-2.5 top-2.5 h-[38%] w-[38%] text-white/90 md:right-3 md:top-3 md:h-[46%] md:w-[46%]"><GameIcon id={g.id} /></span>
                <span className="display text-[19px] leading-tight md:text-[24px]">{g.name}</span>
                <span className="text-[13px] font-bold text-white/80 md:text-[14px]">{g.skill}</span>
              </>
            );
            const cls = "relative flex h-[128px] flex-col justify-end overflow-hidden rounded-[22px] p-3.5 text-white md:h-[168px] md:p-5";
            return unlocked ? (
              <Link key={g.id} href={`${base}/games/${g.id}`} className={`${cls} active:scale-[0.97]`} style={{ background: g.tone }}>{tile}</Link>
            ) : (
              <div key={g.id} className={`${cls} opacity-45 grayscale`} style={{ background: g.tone }} aria-disabled>{tile}</div>
            );
          })}
        </div>
      </section>

      <section className="min-w-0">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="display text-[22px] md:text-[26px]">My dinos</h2>
          <span className="text-[15px] font-bold text-muted">{home} of {TOTAL_DINOS}</span>
        </div>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:gap-3">
          {slots.map((s) =>
            s.home ? (
              <button
                key={s.dino.id}
                onClick={() => {
                  sound.tap();
                  say(SPECIES_INFO[s.dino.species].say);
                  setPoked(s.dino.id);
                  setTimeout(() => setPoked(null), 900);
                }}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-[18px] border bg-card p-2 ${s.isNew ? "border-[3px] border-volt" : "border-line"}`}
              >
                <DinoArt species={s.dino.species} color={s.dino.color} className={`w-[86%] ${poked === s.dino.id ? "game-dance" : ""}`} />
                <span className="mt-0.5 w-full truncate text-center text-[11px] font-bold text-muted md:text-[13px]">{SPECIES_INFO[s.dino.species].name}</span>
                {s.isNew && <span className="display absolute -right-1.5 -top-2 rounded-[8px] bg-volt px-1.5 py-0.5 text-[11px] text-onvolt">New!</span>}
              </button>
            ) : (
              <div key={s.dino.id} className="grid aspect-square place-items-center rounded-[18px] bg-soft p-3" aria-label="Not hatched yet">
                <EggArt mystery className="h-[78%]" />
              </div>
            ),
          )}
        </div>
      </section>
    </div>
  );
}
