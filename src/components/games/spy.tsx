"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Lightbulb, Lock, Star, Volume2, X } from "lucide-react";
import { shuffled } from "@/lib/games/dinos";
import { SPY_H, SPY_SCENES, SPY_W, type SpyItem, type SpyScene } from "@/lib/games/spy-scenes";
import { CHEERS, GameFrame, NUMBER_WORDS, pick, readNumber, say, sound, useLandscape, writeNumber, type BoardProps, type GameProps } from "./kit";

const playsKey = (personId: string, scene: string) => `wos-spy:${personId}:${scene}`;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** A square cut-out of the painting around one thing. Sized in em, so the tile's font-size sets how big it is. */
function Crop({ scene, item, className = "" }: { scene: SpyScene; item: SpyItem; className?: string }) {
  const [x, y, r] = item.spots[0];
  const side = Math.max(r * 2.3, 90);
  return (
    <span
      aria-hidden
      className={`block h-[1em] w-[1em] bg-no-repeat ${className}`}
      style={{ backgroundImage: `url(${scene.src})`, backgroundSize: `${SPY_W / side}em auto`, backgroundPosition: `${-(x - side / 2) / side}em ${-(y - side / 2) / side}em` }}
    />
  );
}

// ---------- Choosing where to explore. More places open as more dinosaurs hatch. ----------
function Shelf({ personId, dinos, choose }: { personId: string; dinos: number; choose: (s: SpyScene) => void }) {
  const landscape = useLandscape();
  useEffect(() => {
    const t = setTimeout(() => say("Pick a place to explore!"), 250);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto px-4 pb-6 pt-3 md:px-6">
      <h2 className="display mb-3 text-[24px] md:text-[32px]">Pick a place to explore</h2>
      <div className={`grid gap-4 ${landscape ? "grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}`}>
        {SPY_SCENES.map((s) => {
          const left = s.need - dinos;
          const plays = readNumber(playsKey(personId, s.id));
          const open = left <= 0;
          return (
            <button
              key={s.id}
              onClick={() => {
                if (open) return choose(s);
                sound.oops();
                say(`Hatch ${NUMBER_WORDS[left] ?? left} more ${left === 1 ? "dinosaur" : "dinosaurs"} to open ${s.name}.`);
              }}
              aria-label={open ? s.name : `${s.name}, locked`}
              className="relative overflow-hidden rounded-[24px] border border-line bg-card text-left active:scale-[0.98]"
            >
              <span className={`block aspect-[3/2] w-full bg-cover bg-center ${open ? "" : "brightness-[0.45] grayscale-[0.6]"}`} style={{ backgroundImage: `url(${s.thumb})` }} />
              {!open && (
                <span className="absolute inset-x-0 top-[22%] grid place-items-center text-white">
                  <span className="grid h-20 w-20 place-items-center rounded-full bg-black/45"><Lock size={40} aria-hidden /></span>
                </span>
              )}
              <span className="flex items-center justify-between gap-2 px-4 py-3">
                <span className="display text-[20px] md:text-[24px]">{s.name}</span>
                {open ? (
                  plays > 0 ? (
                    <span className="flex flex-none text-[#f2b705]" aria-label={`Played ${plays} times`}>
                      {Array.from({ length: Math.min(3, plays) }, (_, i) => <Star key={i} size={22} fill="currentColor" aria-hidden />)}
                    </span>
                  ) : (
                    <span className="display flex-none rounded-[8px] bg-volt px-2 py-0.5 text-[13px] text-onvolt">New!</span>
                  )
                ) : (
                  <span className="flex-none text-[14px] font-bold text-muted">Hatch {left} more</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------- The hunt: one big painting to slide around, and a tray of things to find in it. ----------
const BUBBLE = 92; // room kept clear above the painting for the clue
function Hunt({ scene, level, personId, done, backHref }: { scene: SpyScene; level: number; personId: string; done: () => void; backHref: string }) {
  const [items] = useState(() => shuffled(scene.items).slice(0, level < 1 ? 6 : level < 2 ? 8 : 9));
  const [found, setFound] = useState<string[]>([]);
  const [target, setTarget] = useState(items[0].id);
  const [cheer, setCheer] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [ripple, setRipple] = useState<{ x: number; y: number; n: number } | null>(null);
  const [view, setView] = useState({ w: 0, h: 0 });
  const [pos, setPos] = useState({ x: 0, y: 0, glide: false });
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const misses = useRef(0);
  const landscape = useLandscape();

  const current = items.find((i) => i.id === target)!;
  const clueFor = useCallback((i: SpyItem) => `I spy ${level < 2 ? i.name : i.clue}`, [level]);

  // How big the painting is drawn: always bigger than the window, so there is somewhere to explore.
  const cover = view.w ? Math.max(view.w / SPY_W, view.h / SPY_H) : 0;
  const scale = cover * (landscape ? (level < 1 ? 1.3 : 1.55) : 1.05);
  const dw = SPY_W * scale, dh = SPY_H * scale;
  const fit = useCallback((x: number, y: number) => ({ x: clamp(x, view.w - dw, 0), y: clamp(y, view.h - dh, BUBBLE) }), [view.w, view.h, dw, dh]);
  const centerOn = useCallback((sx: number, sy: number) => fit(view.w / 2 - sx * scale, (view.h + BUBBLE) / 2 - sy * scale), [fit, view.w, view.h, scale]);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setView({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Start in the middle, and stay inside the painting when the iPad is turned.
  const sized = useRef(false);
  useEffect(() => {
    if (!view.w) return;
    setPos((p) => ({ ...(sized.current ? fit(p.x, p.y) : centerOn(SPY_W / 2, SPY_H / 2)), glide: false }));
    sized.current = true;
  }, [view.w, view.h, fit, centerOn]);

  // Say each new clue. The very first one also explains how to look around.
  const first = useRef(true);
  useEffect(() => {
    const line = `${first.current ? "Slide the picture to look around. " : ""}${clueFor(current)}`;
    first.current = false;
    const t = setTimeout(() => say(line), 300);
    return () => clearTimeout(t);
  }, [current, clueFor]);

  const showHint = useCallback(() => {
    const [sx, sy] = current.spots[0];
    setPos({ ...centerOn(sx, sy), glide: true });
    setHint(true);
    say(`Look here! ${clueFor(current)}`);
  }, [current, centerOn, clueFor]);
  // Stuck for a while? The painting slides over and the spot glows. Nobody is left hunting forever.
  useEffect(() => {
    if (hint || cheer) return;
    const t = setTimeout(showHint, 30000);
    return () => clearTimeout(t);
  }, [hint, cheer, showHint, found.length, pos.x, pos.y]);

  function win(item: SpyItem) {
    const all = [...found, item.id];
    setFound(all);
    setHint(false);
    misses.current = 0;
    sound.good();
    const line = `You found ${item.name}!`;
    setCheer(line);
    say(`${pick(CHEERS)} ${line}`);
    const next = items.find((i) => !all.includes(i.id));
    setTimeout(() => {
      setCheer(null);
      if (next) setTarget(next.id);
      else {
        writeNumber(playsKey(personId, scene.id), readNumber(playsKey(personId, scene.id)) + 1);
        done();
      }
    }, 2000);
  }

  function tap(clientX: number, clientY: number) {
    if (cheer) return;
    const r = box.current!.getBoundingClientRect();
    const px = clientX - r.left, py = clientY - r.top;
    const ix = (px - pos.x) / scale, iy = (py - pos.y) / scale;
    const pad = 20 / scale; // little fingers get some slack
    const hits = (i: SpyItem) => i.spots.some(([x, y, rad]) => Math.hypot(ix - x, iy - y) <= rad + pad);
    const open = items.filter((i) => !found.includes(i.id));
    const hit = hits(current) ? current : open.filter(hits).sort((a, b) => a.spots[0][2] - b.spots[0][2])[0];
    if (hit) return win(hit);
    setRipple({ x: px, y: py, n: Date.now() });
    sound.tap();
    // Something else in the painting? Name it, so every tap teaches a word.
    const other = scene.items.filter((i) => !found.includes(i.id) && hits(i)).sort((a, b) => a.spots[0][2] - b.spots[0][2])[0];
    if (other) say(`That's ${other.name}. Keep looking!`);
    if (++misses.current >= 3) {
      misses.current = 0;
      setTimeout(showHint, other ? 1800 : 200);
    }
  }

  const [hx, hy, hr] = current.spots[0];
  const mapW = landscape ? 150 : 96;
  return (
    <div className="fixed inset-0 z-[5] flex flex-col bg-pine pb-[env(safe-area-inset-bottom)] text-ink">
      <div
        ref={box}
        className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden"
        style={{ background: scene.sky }}
        onPointerDown={(e) => {
          if (drag.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const mx = e.clientX - d.sx, my = e.clientY - d.sy;
          if (!d.moved && Math.hypot(mx, my) < 10) return;
          d.moved = true;
          setPos({ ...fit(d.ox + mx, d.oy + my), glide: false });
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          drag.current = null;
          if (!d.moved) tap(e.clientX, e.clientY);
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        <div
          className={`absolute left-0 top-0 origin-top-left bg-cover ${pos.glide ? "transition-transform duration-700 ease-out" : ""}`}
          style={{ width: dw, height: dh, transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`, backgroundImage: `url(${scene.src}), url(${scene.thumb})` }}
          role="img"
          aria-label={`${scene.name}, a busy picture to search`}
        >
          {items.filter((i) => found.includes(i.id)).map((i) => {
            const [x, y, r] = i.spots[0];
            const fresh = cheer && found.at(-1) === i.id;
            return (
              <span key={i.id} aria-hidden className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 ${fresh ? "" : "opacity-80"}`} style={{ left: x * scale, top: y * scale, width: Math.max(r * 2.2 * scale, 64), height: Math.max(r * 2.2 * scale, 64) }}>
                <span className={`absolute inset-0 rounded-full border-[6px] border-white shadow-[0_0_0_5px_var(--wos-done),0_0_30px_8px_rgba(255,255,255,.7)] ${fresh ? "game-pop" : "border-[4px] shadow-[0_0_0_3px_var(--wos-done)]"}`} />
                {fresh && [0, 1, 2, 3, 4].map((n) => (
                  <Star key={n} size={n % 2 ? 26 : 38} fill="#ffd23f" color="#f2a900" className="spy-star absolute left-1/2 top-1/2" style={{ "--a": `${n * 72 - 90}deg`, animationDelay: `${n * 0.05}s` } as React.CSSProperties} />
                ))}
                {!fresh && <span className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full bg-[var(--wos-done)] text-white"><Check size={18} strokeWidth={3.5} /></span>}
              </span>
            );
          })}
          {hint && !cheer && (
            <span aria-hidden className="game-glow pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[6px] border-[#ffd23f] shadow-[0_0_40px_14px_rgba(255,210,63,.75)]" style={{ left: hx * scale, top: hy * scale, width: Math.max(hr * 2.4 * scale, 80), height: Math.max(hr * 2.4 * scale, 80) }} />
          )}
        </div>
        {ripple && <span key={ripple.n} aria-hidden className="spy-ripple pointer-events-none absolute h-16 w-16 rounded-full border-4 border-white/90" style={{ left: ripple.x - 32, top: ripple.y - 32 }} />}

        {/* What floats over the painting: way out, the clue, a hint, and a little map. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 px-3 pt-[max(12px,env(safe-area-inset-top))] md:gap-3 md:px-4">
          <Link href={backHref} aria-label="Back to Dino Valley" onPointerDown={(e) => e.stopPropagation()} className="pointer-events-auto grid h-14 w-14 flex-none place-items-center rounded-full bg-white text-[#112524] shadow-[0_4px_14px_rgba(0,0,0,.3)] md:h-16 md:w-16">
            <X size={28} strokeWidth={2.6} aria-hidden />
          </Link>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => say(cheer ?? clueFor(current))}
            className="pointer-events-auto mx-auto flex min-w-0 items-center gap-3 rounded-[26px] bg-white py-2 pl-2 pr-5 text-left text-[#112524] shadow-[0_6px_20px_rgba(0,0,0,.35)]"
          >
            <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[#ff8a3d] text-white md:h-14 md:w-14"><Volume2 size={26} aria-hidden /></span>
            <span className="display min-w-0 text-[17px] leading-tight md:text-[26px]" aria-live="polite">{cheer ?? clueFor(current)}</span>
          </button>
          <div className="flex flex-none flex-col items-end gap-2">
            <button onPointerDown={(e) => e.stopPropagation()} onClick={() => !cheer && showHint()} aria-label="Show me where" className="pointer-events-auto grid h-14 w-14 place-items-center rounded-full bg-white text-[#b07a06] shadow-[0_4px_14px_rgba(0,0,0,.3)] md:h-16 md:w-16">
              <Lightbulb size={30} fill="#ffd23f" aria-hidden />
            </button>
            {view.w > 0 && (
              <span aria-hidden className="relative block overflow-hidden rounded-[10px] border-[3px] border-white bg-cover shadow-[0_4px_12px_rgba(0,0,0,.35)]" style={{ width: mapW, height: (mapW * SPY_H) / SPY_W, backgroundImage: `url(${scene.thumb})` }}>
                <i className="absolute rounded-[4px] border-2 border-[#ff8a3d] bg-[#ff8a3d]/25" style={{ left: `${(-pos.x / dw) * 100}%`, top: `${(Math.max(0, -pos.y) / dh) * 100}%`, width: `${(view.w / dw) * 100}%`, height: `${(Math.min(view.h, dh + pos.y) / dh) * 100}%` }} />
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-none flex-wrap items-center justify-center gap-2 px-2 py-2.5 text-[52px] md:gap-3 md:py-3 md:text-[84px]" aria-label={`${found.length} of ${items.length} found`}>
        {items.map((i) => {
          const got = found.includes(i.id);
          const now = i.id === target && !got;
          return (
            <button
              key={i.id}
              disabled={got || !!cheer}
              onClick={() => {
                sound.tap();
                setHint(false);
                if (i.id === target) say(clueFor(i));
                else setTarget(i.id);
              }}
              aria-label={got ? `${i.name}, found` : i.name}
              className={`relative flex-none overflow-visible rounded-[0.24em] border-[0.055em] bg-white transition-transform ${got ? "border-[var(--wos-done)]" : now ? "-translate-y-[0.08em] scale-110 border-[#ff8a3d]" : "border-white"}`}
            >
              <Crop scene={scene} item={i} className={`rounded-[0.18em] ${got ? "opacity-60" : ""}`} />
              {got && <span className="absolute -right-[0.1em] -top-[0.12em] grid h-[0.36em] w-[0.36em] place-items-center rounded-full bg-[var(--wos-done)] text-white"><Check className="h-[0.24em] w-[0.24em]" strokeWidth={4} aria-hidden /></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Board({ level, done, personId, dinos, backHref }: BoardProps & { personId: string; dinos: number; backHref: string }) {
  const [scene, setScene] = useState<SpyScene | null>(null);
  if (!scene) return <Shelf personId={personId} dinos={dinos} choose={(s) => { sound.tap(); setScene(s); }} />;
  return <Hunt scene={scene} level={level} personId={personId} done={done} backHref={backHref} />;
}

export default function Spy(props: GameProps) {
  return <GameFrame {...props} id="spy" title="I Spy" rounds={1}>{(p) => <Board {...p} personId={props.personId} dinos={props.dinos} backHref={props.backHref} />}</GameFrame>;
}
