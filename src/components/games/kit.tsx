"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Footprints, Volume2, X } from "lucide-react";
import { dinoName, type Dino, type GameId } from "@/lib/games/dinos";
import { DinoArt, HILLS, LeafArt } from "./dino-art";

// ---------- Voice. The players can't read yet, so every game says what to do. ----------
let lastSaid = "";
let heard = false;
export function say(text: string) {
  lastSaid = text;
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.9;
    u.pitch = 1.15;
    u.onstart = () => (heard = true);
    synth.speak(u);
  } catch {
    // No voice on this device: the games still work by sight.
  }
}
/** iPad and iPhone only speak after a touch, so the first touch repeats whatever was missed. */
export function useVoiceUnlock() {
  useEffect(() => {
    const again = () => {
      if (!heard && lastSaid) say(lastSaid);
    };
    window.addEventListener("pointerdown", again, { once: true });
    return () => window.removeEventListener("pointerdown", again);
  }, []);
}

// ---------- Sounds, made on the spot. ----------
let ctx: AudioContext | null = null;
function note(freq: number, at: number, len: number, type: OscillatorType = "triangle", vol = 0.13) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    const t = ctx.currentTime + at;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + len);
  } catch {
    // Sound is a bonus.
  }
}
export const sound = {
  tap: () => note(520, 0, 0.08),
  good: () => [660, 880, 1175].forEach((f, i) => note(f, i * 0.09, 0.16)),
  oops: () => note(196, 0, 0.18, "sine", 0.1),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, i * 0.12, 0.22)),
  crack: () => [0, 0.05, 0.11].forEach((t, i) => note(1400 - i * 300, t, 0.05, "square", 0.05)),
  roar: () => [140, 120, 96].forEach((f, i) => note(f, i * 0.12, 0.3, "sawtooth", 0.09)),
};

export const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
export const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const CHEERS = ["Yes!", "You got it!", "Great job!", "Roar! That's right!", "Nice one!"];

// ---------- What's kept on this iPad or phone: how far each game has got, and today's leaves. ----------
const levelKey = (personId: string, game: string) => `wos-game:${personId}:${game}`;
const leafKey = (personId: string, day: string) => `wos-leaves:${personId}:${day}`;
export function readNumber(key: string) {
  try {
    return Number(window.localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}
export function writeNumber(key: string, n: number) {
  try {
    window.localStorage.setItem(key, String(n));
  } catch {
    // Private mode: progress just lasts for this visit.
  }
}
/** Today's one play from a job's game, and whether that game has been announced yet. */
export const ticketKey = (personId: string, day: string, stop: string) => `wos-ticket:${personId}:${day}:${stop}`;
export const newsKey = (personId: string, day: string, stop: string) => `wos-ticket-seen:${personId}:${day}:${stop}`;
export const leavesToday = (personId: string, day: string) => readNumber(leafKey(personId, day));
export const levelOf = (personId: string, game: string) => readNumber(levelKey(personId, game));
export const MAX_LEVEL = 5;

// ---------- The frame every game sits in. ----------
export type BoardProps = { level: number; buddy: Dino | null; done: () => void };
/** `dinos` is how many dinosaurs are home so far; some games open more to explore as it grows. */
/** `ticket` is the job that opened this game. A ticket is good for one finished game; without one, play as much as you like. */
export type GameProps = { personId: string; today: string; backHref: string; buddy: Dino | null; dinos: number; ticket?: string | null };

export function GameFrame({ id, title, rounds, personId, today, backHref, buddy, ticket = null, children }: GameProps & { id: GameId; title: string; rounds: number; children: (p: BoardProps) => React.ReactNode }) {
  const [state, setState] = useState(() => ({ level: Math.min(MAX_LEVEL, levelOf(personId, id)), round: 0, run: 0, won: false, leaves: leavesToday(personId, today) }));
  // Only a finished game uses the ticket up, so leaving halfway (or a stray tap on the X) costs nothing.
  const [spent] = useState(() => ticket !== null && readNumber(ticketKey(personId, today, ticket)) > 0);
  useEffect(() => {
    if (!spent) return;
    const t = setTimeout(() => say(PLAYED_LINE), 250);
    return () => clearTimeout(t);
  }, [spent]);
  useVoiceUnlock();
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  function done() {
    if (state.round + 1 < rounds) return setState((s) => ({ ...s, round: s.round + 1 }));
    writeNumber(levelKey(personId, id), Math.min(MAX_LEVEL, state.level + 1));
    writeNumber(leafKey(personId, today), state.leaves + 1);
    if (ticket !== null) writeNumber(ticketKey(personId, today, ticket), 1);
    sound.win();
    say(buddy ? `You did it! A leaf for your ${dinoName(buddy)}!` : "You did it!");
    setState((s) => ({ ...s, won: true, leaves: s.leaves + 1 }));
  }
  const again = () => setState((s) => ({ ...s, level: Math.min(MAX_LEVEL, levelOf(personId, id)), round: 0, run: s.run + 1, won: false }));

  return (
    <div className="fixed inset-0 z-[80] flex touch-none select-none flex-col overflow-hidden bg-canvas pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[max(12px,env(safe-area-inset-top))] text-ink">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[30dvh] bg-[length:100%_100%] bg-bottom bg-no-repeat opacity-70" style={{ backgroundImage: HILLS }} />
      <header className="relative flex flex-none items-center gap-3 px-4 md:px-6">
        <Link href={backHref} aria-label="Back" className="grid h-14 w-14 flex-none place-items-center rounded-[18px] border border-line bg-card">
          <X size={28} strokeWidth={2.6} aria-hidden />
        </Link>
        <h1 className="display min-w-0 flex-1 truncate text-[19px] md:text-[28px]">{title}</h1>
        <div className="flex flex-none items-center gap-1.5" aria-label={`Round ${state.round + 1} of ${rounds}`}>
          {Array.from({ length: rounds }, (_, i) => (
            <span key={i} className={`h-3 w-6 rounded-full md:w-9 ${rounds > 3 ? "w-4" : ""} ${i < state.round || state.won ? "bg-[var(--wos-done)]" : i === state.round ? "bg-volt" : "bg-soft"}`} />
          ))}
        </div>
      </header>
      <div key={`${state.run}-${state.round}`} className="relative flex min-h-0 flex-1 flex-col">
        {!state.won && !spent && children({ level: state.level, buddy, done })}
      </div>
      {spent && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-6 bg-pine px-6 text-center text-white">
          <h2 className="display max-w-[560px] text-[30px] md:text-[44px]">{PLAYED_LINE}</h2>
          <BackToTrail href={backHref} />
        </div>
      )}
      {state.won && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-pine/95 px-6 text-center text-white">
          <Confetti />
          {buddy && <DinoArt species={buddy.species} color={buddy.color} className="game-dance h-[30vmin] max-h-[260px]" />}
          <h2 className="display text-[40px] md:text-[56px]">You did it!</h2>
          <p className="flex items-center gap-2 text-[20px] font-bold md:text-[24px]">
            <LeafArt className="h-8 w-8" /> {state.leaves} {state.leaves === 1 ? "leaf" : "leaves"} today
          </p>
          <div className="mt-3 flex w-full max-w-[560px] flex-col gap-3 sm:flex-row">
            {ticket !== null ? <BackToTrail href={backHref} /> : <>
            <button onClick={again} className="display h-[72px] flex-none rounded-[22px] bg-volt sm:flex-1 text-[24px] text-onvolt active:scale-[0.97]">Play again</button>
            <Link href={backHref} className="display grid h-[72px] flex-none place-items-center rounded-[22px] bg-white/15 sm:flex-1 text-[24px] active:scale-[0.97]">Dino Valley</Link>
            </>}
          </div>
        </div>
      )}
    </div>
  );
}

const PLAYED_LINE = "You played this one! Finish all your jobs to play it again.";
function BackToTrail({ href }: { href: string }) {
  return (
    <Link href={href} className="display flex h-[96px] w-full max-w-[420px] flex-none items-center justify-center gap-3 rounded-[28px] bg-volt text-[26px] text-onvolt active:scale-[0.97] sm:mx-auto">
      <Footprints size={44} aria-hidden /> My trail
    </Link>
  );
}

/** The spoken instruction at the top of a round. Tapping the speaker says it again. */
export function Prompt({ text, speak = text }: { text: string; speak?: string }) {
  useEffect(() => {
    const t = setTimeout(() => say(speak), 250);
    return () => clearTimeout(t);
  }, [speak]);
  return (
    <button onClick={() => say(speak)} className="mx-4 mt-3 flex flex-none items-center gap-3 rounded-[22px] border border-line bg-card px-4 py-3 text-left md:mx-6 md:px-5 md:py-4">
      <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-volt text-onvolt md:h-14 md:w-14"><Volume2 size={26} aria-hidden /></span>
      <span className="display text-[22px] md:text-[30px]">{text}</span>
    </button>
  );
}

const BITS = ["#ff9f45", "#6fb342", "#f2c230", "#ffffff", "#e0664f", "#3d8fd6"];
export function Confetti({ count = 60 }: { count?: number }) {
  const [bits] = useState(() =>
    Array.from({ length: count }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 1.2, time: 2.2 + Math.random() * 1.8, w: 8 + Math.random() * 8, color: BITS[i % BITS.length] })),
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {bits.map((b, i) => (
        <i key={i} className="game-fall absolute top-0 block rounded-[2px]" style={{ left: `${b.left}%`, width: b.w, height: b.w * 1.5, background: b.color, animationDelay: `${b.delay}s`, animationDuration: `${b.time}s` }} />
      ))}
    </div>
  );
}

// ---------- Dragging with a finger. ----------
export const inside = (el: Element | null, x: number, y: number, pad = 24) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
};

/**
 * A piece that follows the finger. `onDrop` gets where the piece's middle ended up and says whether it landed
 * somewhere good; if not, the piece glides home. touch-action is off so a drag never scrolls the page.
 */
export function Draggable({ onDrop, onGrab, children, className = "" }: { onDrop: (x: number, y: number) => boolean; onGrab?: () => void; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0, held: false });
  function end(e: React.PointerEvent) {
    if (!start.current || start.current.id !== e.pointerId) return;
    start.current = null;
    const r = ref.current!.getBoundingClientRect();
    const ok = e.type === "pointerup" && onDrop(r.left + r.width / 2, r.top + r.height / 2);
    if (!ok) setPos({ x: 0, y: 0, held: false });
  }
  return (
    <div
      ref={ref}
      onPointerDown={(e) => {
        if (start.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        setPos({ x: 0, y: 0, held: true });
        sound.tap();
        onGrab?.();
      }}
      onPointerMove={(e) => {
        if (start.current?.id === e.pointerId) setPos({ x: e.clientX - start.current.x, y: e.clientY - start.current.y, held: true });
      }}
      onPointerUp={end}
      onPointerCancel={end}
      className={`touch-none ${pos.held ? "relative z-30 cursor-grabbing" : "cursor-grab transition-transform duration-300"} ${className}`}
      style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${pos.held ? 1.12 : 1})`, filter: pos.held ? "drop-shadow(0 14px 12px rgba(0,0,0,.28))" : undefined }}
    >
      {children}
    </div>
  );
}

const wide = () => window.matchMedia("(orientation: landscape)");
/** True when the screen is wider than tall, so boards can lay out for either way up. */
export function useLandscape() {
  return useSyncExternalStore(
    (cb) => {
      const m = wide();
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => wide().matches,
    () => true,
  );
}

const never = () => () => {};
/** A number kept on this device (a level, today's leaves). Reads 0 on the server and until the page is live. */
export function useStoredNumber(key: string) {
  return useSyncExternalStore(never, () => readNumber(key), () => 0);
}
/** Several kept yes/no marks at once, as a string of 1s and 0s. Null on the server and until the page is live. */
export function useMarks(keys: string[]) {
  return useSyncExternalStore<string | null>(never, () => keys.map((k) => (readNumber(k) > 0 ? "1" : "0")).join(""), () => null);
}
export const leafKeyFor = leafKey;
/** Whether this device has already shown something once (today's hatch). Reads "yes" on the server so nothing flashes. */
export function useSeen(key: string) {
  return useSyncExternalStore(never, () => readNumber(key) > 0, () => true);
}
export const markSeen = (key: string) => writeNumber(key, 1);
