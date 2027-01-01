import type { GameId } from "@/lib/games/dinos";
import { DinoArt, EggArt, LeafArt } from "./dino-art";

/** Each game's own picture. */
export function GameIcon({ id }: { id: GameId }) {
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
