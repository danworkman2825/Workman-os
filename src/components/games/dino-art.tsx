import { COLORS, type ColorName, type Species } from "@/lib/games/dinos";

// Every picture in the games is a little clay model, painted once and kept in public/art/clay.
const clay = (name: string) => `url(/art/clay/${name}.webp)`;
const nameOf = (hex: string | undefined, fallback: ColorName, allowed?: readonly ColorName[]): ColorName => {
  const found = (Object.keys(COLORS) as ColorName[]).find((c) => COLORS[c] === hex);
  return found && (!allowed || allowed.includes(found)) ? found : fallback;
};
const piece = "block bg-contain bg-center bg-no-repeat";

/** One dinosaur. `shadow` shows only its outline, for the shadow game. */
export function DinoArt({ species, color, shadow = false, className = "", flip = false }: { species: Species; color: ColorName; shadow?: boolean; className?: string; flip?: boolean }) {
  return <span aria-hidden className={`${piece} aspect-[6/5] ${shadow ? "game-shade" : ""} ${className}`} style={{ backgroundImage: clay(`${species}-${color}`), transform: flip ? "scaleX(-1)" : undefined }} />;
}

export function EggArt({ spot, cracks = 0, mystery = false, className = "" }: { spot?: string; cracks?: number; mystery?: boolean; className?: string }) {
  return (
    <span aria-hidden className={`${piece} relative aspect-[4/5] ${className}`} style={{ backgroundImage: clay(`egg-${nameOf(spot, "orange")}`), filter: mystery ? "grayscale(1) opacity(0.4)" : undefined }}>
      {(cracks > 0 || mystery) && (
        <svg viewBox="0 0 80 100" className="absolute inset-0 h-full w-full">
          {mystery && <text x={40} y={68} textAnchor="middle" fontSize={40} fontWeight={800} fill="#000" style={{ fontFamily: "var(--font-display)" }}>?</text>}
          {cracks >= 1 && <path d="M40 8l-5 12l8 8l-6 10" stroke="#3a2a1a" strokeWidth={2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
          {cracks >= 2 && <path d="M8 52l12 8l10-10l10 10" stroke="#3a2a1a" strokeWidth={2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
          {cracks >= 3 && <path d="M40 60l10-10l10 10l12-8M37 38l9 6" stroke="#3a2a1a" strokeWidth={2.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
        </svg>
      )}
    </span>
  );
}
/** The two halves of a broken shell, for the hatch. */
export function ShellHalf({ top, spot, className = "" }: { top: boolean; spot?: string; className?: string }) {
  const clip = top ? "polygon(0 0,100% 0,100% 50%,84% 44%,70% 56%,56% 44%,42% 56%,28% 44%,14% 56%,0 48%)" : "polygon(0 52%,14% 60%,28% 48%,42% 60%,56% 48%,70% 60%,84% 48%,100% 56%,100% 100%,0 100%)";
  return (
    <div className={className} style={{ clipPath: clip }} aria-hidden>
      <EggArt spot={spot} className="h-full w-full" />
    </div>
  );
}

export function LeafArt({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`${piece} aspect-square ${className}`} style={{ backgroundImage: clay("leaf") }} />;
}
const BERRIES = ["red", "purple", "blue", "orange", "yellow"] as const;
export function BerryArt({ color, className = "" }: { color?: string; className?: string }) {
  return <span aria-hidden className={`${piece} aspect-square ${className}`} style={{ backgroundImage: clay(`berry-${nameOf(color, "red", BERRIES)}`) }} />;
}
export function NestArt({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`${piece} aspect-[2/1] ${className}`} style={{ backgroundImage: NEST }} />;
}

/** The nest the eggs sit in, and the hills along the bottom of every game. */
export const NEST = clay("nest");
export const HILLS = clay("hills");
