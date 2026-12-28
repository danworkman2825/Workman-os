import { COLORS, type ColorName, type Species } from "@/lib/games/dinos";

/** Mixes a hex color toward dark green-black, for legs and shading. */
function shade(hex: string, keep = 0.72) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number, to: number) => Math.round(c * keep + to * (1 - keep));
  const r = mix((n >> 16) & 255, 16), g = mix((n >> 8) & 255, 32), b = mix(n & 255, 15);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function Eye({ x, y, r = 3.2 }: { x: number; y: number; r?: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill="#fff" />
      <circle cx={x + 0.8} cy={y + 0.4} r={r * 0.55} fill="#1d2b14" />
    </>
  );
}
const Leg = ({ x, c, w = 12 }: { x: number; c: string; w?: number }) => <rect x={x} y={72} width={w} height={22} rx={5} fill={c} />;

/** Each dinosaur is drawn from a few soft shapes on a 120 x 100 canvas. `flat` draws one solid color, for shadows. */
function Body({ species, c, flat }: { species: Species; c: string; flat: boolean }) {
  const d = flat ? c : shade(c);
  const accent = flat ? c : species === "stego" || species === "spino" ? "#ff9f45" : "#fff6dc";
  const eye = (x: number, y: number, r?: number) => (flat ? null : <Eye x={x} y={y} r={r} />);
  const spot = flat ? "none" : "#ffffff4d";
  switch (species) {
    case "bronto":
      return (
        <>
          <path d="M34 60Q10 62 4 78Q22 76 38 72Z" fill={c} />
          <path d="M76 58Q86 40 92 22Q94 10 104 10Q116 10 114 20Q113 28 102 28Q98 46 92 64Z" fill={c} />
          <ellipse cx={60} cy={62} rx={32} ry={20} fill={c} />
          <Leg x={40} c={d} /><Leg x={68} c={d} />
          <circle cx={52} cy={56} r={4} fill={spot} /><circle cx={66} cy={62} r={5} fill={spot} /><circle cx={56} cy={68} r={3} fill={spot} />
          {eye(106, 17)}
          {!flat && <path d="M106 23q4 2 7-1" stroke="#1d2b14" strokeWidth={1.6} fill="none" strokeLinecap="round" />}
        </>
      );
    case "rex":
      return (
        <>
          <path d="M36 58Q12 50 4 34Q26 40 44 46Z" fill={c} />
          <ellipse cx={54} cy={58} rx={24} ry={22} fill={c} />
          <rect x={60} y={12} width={46} height={32} rx={14} fill={c} />
          {!flat && <path d="M78 34h26" stroke="#1d2b14" strokeWidth={1.8} strokeLinecap="round" />}
          {!flat && <path d="M82 34l3 5l3-5M92 34l3 5l3-5" fill="#fff" />}
          <rect x={72} y={52} width={14} height={6} rx={3} fill={d} />
          <Leg x={40} c={d} w={13} /><Leg x={60} c={d} w={13} />
          <ellipse cx={52} cy={64} rx={12} ry={10} fill={spot} />
          {eye(88, 23, 3.6)}
        </>
      );
    case "stego":
      return (
        <>
          <path d="M30 34l8-16l8 16ZM46 28l9-18l9 18ZM64 28l9-18l9 18ZM82 36l7-14l7 14Z" fill={accent} />
          <path d="M30 62Q10 58 3 46Q8 64 30 72Z" fill={c} />
          <ellipse cx={60} cy={60} rx={34} ry={22} fill={c} />
          <ellipse cx={100} cy={70} rx={13} ry={9} fill={c} />
          <Leg x={38} c={d} /><Leg x={70} c={d} />
          {eye(103, 67, 2.8)}
        </>
      );
    case "tri":
      return (
        <>
          <path d="M26 60Q10 60 4 72Q20 72 30 70Z" fill={c} />
          <ellipse cx={52} cy={62} rx={30} ry={20} fill={c} />
          <circle cx={82} cy={44} r={22} fill={d} />
          <ellipse cx={96} cy={56} rx={18} ry={14} fill={c} />
          <path d="M88 42l4-22l6 20ZM100 44l8-18l2 20ZM110 58l9-4l-7 9Z" fill={accent} />
          <Leg x={34} c={d} /><Leg x={60} c={d} />
          {eye(98, 54, 3)}
        </>
      );
    case "ptero":
      return (
        <>
          <path d="M58 50L6 22Q22 62 54 64Z" fill={d} />
          <path d="M62 50L114 22Q98 62 66 64Z" fill={d} />
          <ellipse cx={60} cy={58} rx={13} ry={16} fill={c} />
          <path d="M56 30L36 16L58 22Z" fill={c} />
          <ellipse cx={62} cy={32} rx={11} ry={9} fill={c} />
          <path d="M70 28L100 36L70 40Z" fill={accent} />
          <rect x={52} y={72} width={5} height={14} rx={2.5} fill={d} /><rect x={63} y={72} width={5} height={14} rx={2.5} fill={d} />
          {eye(64, 30, 3)}
        </>
      );
    case "anky":
      return (
        <>
          <path d="M28 62Q16 58 12 52" stroke={c} strokeWidth={9} fill="none" strokeLinecap="round" />
          <circle cx={10} cy={48} r={9} fill={d} />
          <ellipse cx={58} cy={64} rx={36} ry={17} fill={c} />
          <path d="M26 56Q58 30 92 56Z" fill={d} />
          <circle cx={40} cy={50} r={4} fill={accent} /><circle cx={54} cy={44} r={4.5} fill={accent} /><circle cx={68} cy={45} r={4.5} fill={accent} /><circle cx={80} cy={51} r={4} fill={accent} />
          <ellipse cx={100} cy={68} rx={13} ry={10} fill={c} />
          <rect x={34} y={74} width={12} height={18} rx={5} fill={d} /><rect x={70} y={74} width={12} height={18} rx={5} fill={d} />
          {eye(104, 65, 2.8)}
        </>
      );
    case "spino":
      return (
        <>
          <path d="M28 58Q52 2 84 54Z" fill={accent} />
          {!flat && <path d="M44 50L50 26M56 50L58 18M68 50L68 24" stroke="#df6420" strokeWidth={2.4} strokeLinecap="round" />}
          <path d="M32 60Q12 56 3 44Q10 64 32 70Z" fill={c} />
          <ellipse cx={56} cy={62} rx={30} ry={17} fill={c} />
          <path d="M76 56Q84 40 92 38L96 54Z" fill={c} />
          <rect x={82} y={34} width={36} height={17} rx={8.5} fill={c} />
          {!flat && <path d="M96 46h18" stroke="#1d2b14" strokeWidth={1.6} strokeLinecap="round" />}
          <Leg x={40} c={d} /><Leg x={64} c={d} />
          {eye(94, 40, 2.8)}
        </>
      );
    case "para":
      return (
        <>
          <path d="M34 58Q12 56 4 70Q22 72 38 68Z" fill={c} />
          <path d="M70 54Q80 44 84 30L98 34Q92 52 84 62Z" fill={c} />
          <path d="M88 24Q72 4 54 10Q72 14 82 32Z" fill={accent} />
          <ellipse cx={96} cy={30} rx={14} ry={9} fill={c} />
          <ellipse cx={56} cy={60} rx={28} ry={19} fill={c} />
          <rect x={74} y={58} width={12} height={6} rx={3} fill={d} />
          <Leg x={40} c={d} w={13} /><Leg x={60} c={d} w={13} />
          <ellipse cx={54} cy={66} rx={12} ry={8} fill={spot} />
          {eye(98, 27, 3)}
          {!flat && <path d="M100 34q4 1 7-2" stroke="#1d2b14" strokeWidth={1.6} fill="none" strokeLinecap="round" />}
        </>
      );
  }
}

export function DinoArt({ species, color, shadow = false, className = "", flip = false }: { species: Species; color: ColorName; shadow?: boolean; className?: string; flip?: boolean }) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <Body species={species} c={shadow ? "var(--game-shadow, #c3cfae)" : COLORS[color]} flat={shadow} />
    </svg>
  );
}

const EGG = "M40 6C62 6 74 40 74 62C74 84 58 96 40 96C22 96 6 84 6 62C6 40 18 6 40 6Z";
export function EggArt({ spot = "#ff9f45", cracks = 0, mystery = false, className = "" }: { spot?: string; cracks?: number; mystery?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 80 100" className={className} aria-hidden>
      <path d={EGG} fill={mystery ? "var(--wos-soft)" : "#fff6dc"} stroke={mystery ? "var(--wos-ring)" : "none"} strokeWidth={2} strokeDasharray="5 5" />
      {mystery ? (
        <text x={40} y={68} textAnchor="middle" fontSize={38} fontWeight={800} fill="var(--wos-muted)" style={{ fontFamily: "var(--font-display)" }}>?</text>
      ) : (
        <>
          <circle cx={28} cy={40} r={7} fill={spot} /><circle cx={52} cy={62} r={9} fill={spot} /><circle cx={30} cy={74} r={5} fill={spot} /><circle cx={50} cy={30} r={4} fill={spot} />
        </>
      )}
      {cracks >= 1 && <path d="M40 8l-5 12l8 8l-6 10" stroke="#1d2b14" strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
      {cracks >= 2 && <path d="M8 52l12 8l10-10l10 10" stroke="#1d2b14" strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
      {cracks >= 3 && <path d="M40 60l10-10l10 10l12-8M37 38l9 6" stroke="#1d2b14" strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  );
}
/** The two halves of a broken shell, for the hatch. */
export function ShellHalf({ top, spot = "#ff9f45", className = "" }: { top: boolean; spot?: string; className?: string }) {
  const clip = top ? "polygon(0 0,100% 0,100% 50%,84% 44%,70% 56%,56% 44%,42% 56%,28% 44%,14% 56%,0 48%)" : "polygon(0 52%,14% 60%,28% 48%,42% 60%,56% 48%,70% 60%,84% 48%,100% 56%,100% 100%,0 100%)";
  return (
    <div className={className} style={{ clipPath: clip }} aria-hidden>
      <EggArt spot={spot} className="h-full w-full" />
    </div>
  );
}

/** Small scenery for the games: a leaf, a volcano, a palm tree, a flower, a bone, a numbered rock. */
export function LeafArt({ color = "#5fae3b", className = "" }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden>
      <path d="M8 52C6 24 24 6 54 6C54 36 36 54 8 52Z" fill={color} />
      <path d="M10 50L44 16M22 38v-12M22 38h13M32 28v-9M32 28h10" stroke="#ffffff88" strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </svg>
  );
}
export function BerryArt({ color = "#e0664f", className = "" }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden>
      <path d="M30 14q2-8 10-9" stroke="#2f7a38" strokeWidth={3} fill="none" strokeLinecap="round" />
      <circle cx={22} cy={34} r={14} fill={color} /><circle cx={40} cy={38} r={14} fill={color} /><circle cx={31} cy={24} r={12} fill={color} />
      <circle cx={18} cy={29} r={3.4} fill="#ffffff88" /><circle cx={28} cy={19} r={3} fill="#ffffff88" />
    </svg>
  );
}
export function VolcanoArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden>
      <path d="M48 26Q60 2 72 26Z" fill="#ffb23c" /><circle cx={44} cy={14} r={5} fill="#ff5a1f" /><circle cx={78} cy={10} r={4} fill="#ff5a1f" />
      <path d="M44 24h32l34 72H10Z" fill="#7c4a34" />
      <path d="M44 24h32l6 14q-8 8-14 0q-6 10-12 0q-8 8-18 0Z" fill="#ff5a1f" />
    </svg>
  );
}
export function PalmArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 120" className={className} aria-hidden>
      <path d="M46 116Q42 70 52 40h8Q54 72 58 116Z" fill="#96692f" />
      <path d="M56 40Q30 20 6 36Q32 30 54 46ZM56 40Q80 16 98 34Q76 30 58 46ZM56 40Q46 10 22 6Q42 18 52 44ZM56 40Q70 8 90 8Q70 20 60 44Z" fill="#2f7a38" />
      <circle cx={52} cy={46} r={5} fill="#7a4a22" /><circle cx={62} cy={46} r={5} fill="#7a4a22" />
    </svg>
  );
}
export function FlowerArt({ color = "#e0664f", className = "" }: { color?: string; className?: string }) {
  return (
    <svg viewBox="0 0 60 80" className={className} aria-hidden>
      <path d="M30 40v36M30 62q-12-2-14-12M30 68q12-2 14-12" stroke="#2f7a38" strokeWidth={4} fill="none" strokeLinecap="round" />
      {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx={30} cy={12} rx={8} ry={12} fill={color} transform={`rotate(${a} 30 26)`} />)}
      <circle cx={30} cy={26} r={7} fill="#fff6dc" />
    </svg>
  );
}
export function BoneArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 50" className={className} aria-hidden>
      <rect x={20} y={19} width={60} height={12} rx={6} fill="#fff6dc" stroke="#d9c79a" strokeWidth={2} />
      {[[16, 15], [16, 35], [84, 15], [84, 35]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={9} fill="#fff6dc" stroke="#d9c79a" strokeWidth={2} />)}
      <rect x={18} y={20} width={64} height={10} rx={5} fill="#fff6dc" />
    </svg>
  );
}
export function RockArt({ n, className = "" }: { n: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 80" className={className} aria-hidden>
      <path d="M8 74Q2 44 22 22Q44 2 70 14Q98 28 94 74Z" fill="#9aa39a" /><path d="M22 22Q44 2 70 14Q50 14 34 30Z" fill="#b9c1b9" />
      <text x={50} y={62} textAnchor="middle" fontSize={38} fontWeight={900} fill="#fff" style={{ fontFamily: "var(--font-display)" }}>{n}</text>
    </svg>
  );
}
