"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Check, House, Play, Volume2 } from "lucide-react";
import { doneForNow, toggleDone } from "@/app/actions";
import { DinoArt, EggArt, NestArt } from "@/components/games/dino-art";
import { GameIcon } from "@/components/games/game-icon";
import { Confetti, markSeen, newsKey, say, sound, ticketKey, useMarks, useSeen, useVoiceUnlock } from "@/components/games/kit";
import { GAMES, type Dino } from "@/lib/games/dinos";
import type { Stop } from "@/lib/games/trail";
import { Hatch } from "./hatch";

const gameOf = (s: Stop) => GAMES.find((g) => g.id === s.game)!;
const PLAYED = "You played this one! Finish all your jobs to play it again.";

// ---------- Where things go. Worked out from the size of the screen, for any number of jobs. ----------
type Pt = { x: number; y: number };
const TOP = 84; // the row of small buttons
const BIG = 1.42; // how much bigger the picture to do now is
function layout(w: number, h: number, n: number) {
  const wide = w > h * 1.1;
  const pts: Pt[] = [];
  let size: number, nest: Pt, nestW: number;
  if (wide) {
    // Along the bottom to the right, then back along the top to the nest. The big button has the bottom right corner.
    const bottom = Math.ceil(n / 2), top = n - bottom;
    const low = TOP + (h - TOP) * 0.7, high = TOP + (h - TOP) * 0.2;
    const lowW = w - Math.min(290, w * 0.26), highStep = w / (top + 1.15);
    size = Math.min(240, (lowW / bottom) * 0.78, highStep * 0.7, (h - TOP) * 0.31);
    const first = (size * BIG) / 2 + 22, lowStep = bottom > 1 ? (lowW - first - size * 0.6) / (bottom - 1) : 0;
    for (let i = 0; i < bottom; i++) pts.push({ x: first + lowStep * i, y: low + (i % 2 ? -1 : 1) * h * 0.045 });
    for (let i = 0; i < top; i++) pts.push({ x: w - highStep * (i + 0.55), y: high + (i % 2 ? -1 : 1) * h * 0.025 });
    nestW = size * 1.05;
    nest = { x: Math.max(nestW * 0.56, highStep * 0.5), y: high + h * 0.03 };
  } else {
    // Side to side, from the bottom up to the nest. The big button runs along the bottom.
    const from = h - Math.min(128, h * 0.145) - 40, room = from - TOP;
    size = Math.min(240, w * 0.33, (room / (n + 1.9)) * 1.5);
    nestW = Math.min(size * 1.1, 200);
    const inset = Math.max(size * 0.8, w * 0.24);
    const first = from - (size * BIG) / 2, last = TOP + nestW * 0.66;
    const at = (i: number): Pt => ({ x: i % 2 ? w - inset : inset, y: first - ((first - last) / n) * i });
    for (let i = 0; i < n; i++) pts.push(at(i));
    nest = at(n);
  }
  return { wide, pts, size, nest, nestW };
}
/** A smooth line through every stop. */
function curve(p: Pt[], round: number) {
  return p.reduce((d, b, i) => {
    if (!i) return `M${b.x} ${b.y}`;
    const a = p[i - 1], z = p[i - 2] ?? a, c = p[i + 1] ?? b;
    return `${d} C${a.x + (b.x - z.x) / round} ${a.y + (b.y - z.y) / round} ${b.x - (c.x - a.x) / round} ${b.y - (c.y - a.y) / round} ${b.x} ${b.y}`;
  }, "");
}

/**
 * The day for a kid who can't read yet: a path of pictures to the nest. The big picture is the job to do now, said out
 * loud; the big check finishes it. Each finished stop turns into a game that can be played once, and when every stop
 * is done the egg hatches and all the games stay open.
 */
export function Trail({ personId, today, base, trainHref, stops: given, hatched, buddy }: {
  personId: string; today: string; base: string; trainHref: string; stops: Stop[]; hatched: Dino | null; buddy: Dino | null;
}) {
  const [pending, start] = useTransition();
  const [stops, finish] = useOptimistic(given, (list, id: string) => list.map((s) => (s.id === id ? { ...s, done: true } : s)));
  const [picked, setPicked] = useState<string | null>(null);
  const [, bump] = useState(0);
  const [hatchClosed, setHatchClosed] = useState(false);
  const [dance, setDance] = useState(false);
  const [view, setView] = useState({ w: 0, h: 0 });
  const box = useRef<HTMLDivElement>(null);
  useVoiceUnlock();

  const played = useMarks(given.map((s) => ticketKey(personId, today, s.id)));
  const seen = useMarks(given.map((s) => newsKey(personId, today, s.id)));
  const hatchKey = `wos-hatch-seen:${personId}:${today}`;
  const hatchSeen = useSeen(hatchKey);

  const all = stops.every((s) => s.done);
  const current = stops.find((s) => s.id === picked && !s.done) ?? stops.find((s) => !s.done) ?? null;
  const at = current ? stops.indexOf(current) : stops.length;
  const isPlayed = (i: number) => played?.[i] === "1";
  // A game that just opened. Comes from the saved day, so it also shows after the workout or when a parent checks a job off.
  const news = !all && !pending && seen !== null ? (given.findLast((s, i) => s.done && seen[i] === "0" && !isPlayed(i)) ?? null) : null;
  const hatching = Boolean(hatched) && !hatchSeen && !hatchClosed;

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setView({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  // Say what's next, once whatever is on top of the trail is out of the way.
  const line = current?.say ?? "You did everything! Pick any game.";
  const quiet = pending || Boolean(news) || hatching || seen === null;
  useEffect(() => {
    if (quiet) return;
    const t = setTimeout(() => say(line), 450);
    return () => clearTimeout(t);
  }, [line, quiet]);

  function closeNews() {
    given.forEach((s) => s.done && markSeen(newsKey(personId, today, s.id)));
    bump((n) => n + 1);
  }
  function check() {
    if (!current || pending) return;
    sound.good();
    say("You did it!");
    const id = current.id;
    start(async () => {
      finish(id);
      await toggleDone(id, true);
    });
  }

  const { wide, pts, size, nest, nestW } = layout(view.w, view.h, stops.length);
  const big = size * BIG;
  const spot = at < stops.length ? pts[at] : null;
  const walkerW = Math.min(size * 0.95, 190);
  // The dinosaur waits beside the picture, on the side it walked in from, and ends up by the nest.
  const walker: Pt = !view.w ? { x: 0, y: 0 }
    : !spot ? { x: nest.x + (wide ? nestW * 0.1 : nest.x < view.w / 2 ? nestW * 0.95 : -nestW * 0.95), y: nest.y + (wide ? nestW * 0.62 : 0) }
    : wide ? { x: Math.max(walkerW * 0.52, spot.x - big * 0.5), y: Math.min(spot.y + big * 0.46, view.h - walkerW * 0.44) }
    : { x: spot.x < view.w / 2 ? spot.x + big * 0.5 + walkerW * 0.42 : spot.x - big * 0.5 - walkerW * 0.42, y: spot.y + big * 0.12 };
  const btn = wide ? Math.min(230, view.w * 0.21, view.h * 0.34) : 0;

  const goCls = "absolute z-30 grid place-items-center bg-volt text-onvolt shadow-[0_9px_0_#cf7420] transition active:translate-y-[6px] active:shadow-[0_3px_0_#cf7420] disabled:opacity-60";
  const goStyle: React.CSSProperties = wide
    ? { right: 24, bottom: 28, width: btn, height: btn, borderRadius: btn * 0.27 }
    : { left: 20, right: 20, bottom: 22, height: Math.min(128, view.h * 0.145), borderRadius: 34 };
  const glyph = wide ? btn * 0.68 : Math.min(92, view.h * 0.11);

  return (
    <main ref={box} className="relative h-[calc(100dvh-56px-env(safe-area-inset-bottom))] min-h-[480px] select-none overflow-hidden bg-[#a3cc62] bg-cover bg-center text-[#1d2b14]" style={{ backgroundImage: "url(/art/jobs/meadow.webp)" }}>
      <h1 className="sr-only">Today&apos;s jobs</h1>
      {view.w > 0 && (
        <>
          <svg aria-hidden className="absolute inset-0 h-full w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {[["#c79a62", 12], ["#ecd1a0", 0]].map(([c, more]) => <path key={c} d={curve([...pts, nest], wide ? 6 : 3.4)} stroke={c as string} strokeWidth={Math.max(20, size * 0.26) + (more as number)} />)}
          </svg>

          {stops.map((s, i) => {
            const now = s === current;
            const d = now ? big : size;
            const game = s.done && (all || !isPlayed(i));
            const style: React.CSSProperties = { left: pts[i].x - d / 2, top: pts[i].y - d / 2, width: d, height: d };
            const ring = "absolute grid place-items-center rounded-full bg-cover bg-center transition-all duration-500";
            if (game)
              return (
                <Link
                  key={s.id}
                  href={`${base}/games/${s.game}${all ? "" : `?job=${encodeURIComponent(s.id)}`}`}
                  aria-label={`Play ${gameOf(s).name}`}
                  onClick={() => { sound.tap(); if (!all) closeNews(); }}
                  className={`${ring} z-10 border-[6px] border-white text-white shadow-[0_8px_18px_#0005] active:scale-95 ${all ? "" : "game-hint"}`}
                  style={{ ...style, background: gameOf(s).tone, animationDuration: "1.8s" }}
                >
                  <span className="h-[62%] w-[62%]"><GameIcon id={s.game} /></span>
                  <span className="absolute -bottom-[4%] -right-[4%] grid h-[42%] w-[42%] place-items-center rounded-full border-4 border-white bg-volt text-onvolt"><Play className="h-1/2 w-1/2" fill="currentColor" aria-hidden /></span>
                </Link>
              );
            return (
              <button
                key={s.id}
                aria-label={s.done ? `${s.title}, done` : s.title}
                aria-current={now ? "step" : undefined}
                onClick={() => {
                  sound.tap();
                  if (s.done) return say(PLAYED);
                  if (now) return say(s.say);
                  setPicked(s.id);
                }}
                className={`${ring} ${now ? "z-20 border-[9px] border-volt shadow-[0_0_0_5px_#fff,0_12px_24px_#0006]" : "border-[6px] border-white shadow-[0_8px_16px_#0004] active:scale-95"}`}
                style={{ ...style, backgroundImage: `url(${s.picture})` }}
              >
                {s.done && <span className="absolute inset-0 rounded-full bg-[#f4f7e9]/45" />}
                {s.done && <span className="game-pop absolute -bottom-[4%] -right-[4%] grid h-[46%] w-[46%] place-items-center rounded-full border-4 border-white bg-[#2f7d35] text-white"><Check className="h-2/3 w-2/3" strokeWidth={4} aria-hidden /></span>}
              </button>
            );
          })}

          {/* The nest at the end of the trail. The egg wobbles harder the closer it gets. */}
          <Link href={`${base}/games`} aria-label="Dino Valley" className="absolute z-10" style={{ left: nest.x - nestW / 2, top: nest.y - nestW * 0.62, width: nestW }}>
            {hatched ? (
              <DinoArt species={hatched.species} color={hatched.color} className="game-dance mx-auto w-[88%]" />
            ) : (
              <span className="game-wobble mx-auto block w-[46%]" style={{ ["--wob" as string]: `${2 + (stops.filter((s) => s.done).length / stops.length) * 9}deg` }}>
                <EggArt cracks={Math.floor((stops.filter((s) => s.done).length / stops.length) * 2.99)} className="w-full" />
              </span>
            )}
            <NestArt className="-mt-[22%] w-full" />
          </Link>

          {/* Once the egg has hatched, that dinosaur is the one in the nest. */}
          {!hatched && (
            <button
              aria-label="Your dinosaur"
              onClick={() => { sound.roar(); setDance(true); setTimeout(() => setDance(false), 1500); }}
              className="absolute z-[25] transition-[left,top] duration-[1300ms] ease-in-out"
              style={{ left: walker.x - walkerW / 2, top: walker.y - walkerW * 0.42, width: walkerW }}
            >
              <DinoArt species={buddy?.species ?? "tri"} color={buddy?.color ?? "green"} className={`w-full ${dance || pending ? "game-dance" : ""}`} />
            </button>
          )}

          {/* While a job is saving, the button stays a resting check, so an excited double tap can't start the next thing. */}
          {pending ? (
            <button disabled aria-label="Saving" className={goCls} style={goStyle}><Check size={glyph} strokeWidth={3.6} aria-hidden /></button>
          ) : all ? (
            <Link href={`${base}/games`} aria-label="Play games" className={goCls} style={goStyle}><Play size={glyph} fill="currentColor" aria-hidden /></Link>
          ) : current?.train ? (
            <Link href={trainHref} aria-label="Start your workout" onClick={() => sound.tap()} className={goCls} style={goStyle}><Play size={glyph} fill="currentColor" aria-hidden /></Link>
          ) : (
            <button onClick={check} disabled={Boolean(news)} aria-label={`I did it: ${current?.title}`} className={goCls} style={goStyle}><Check size={glyph} strokeWidth={3.6} aria-hidden /></button>
          )}
        </>
      )}

      <header className="absolute inset-x-0 top-0 z-30 flex items-center gap-3 px-4 pt-[max(14px,env(safe-area-inset-top))]">
        <form action={doneForNow}>
          <button aria-label="Done for now" className="grid h-14 w-14 place-items-center rounded-full bg-white shadow-[0_4px_12px_#0003] active:scale-95"><House size={28} aria-hidden /></button>
        </form>
        <button onClick={() => say(line)} aria-label="Say it again" className="grid h-14 w-14 place-items-center rounded-full bg-white shadow-[0_4px_12px_#0003] active:scale-95"><Volume2 size={30} aria-hidden /></button>
        {/* For whoever is helping. The kid gets the picture and the voice. */}
        <p className="min-w-0 flex-1 line-clamp-2 text-center text-[14px] font-bold leading-tight md:text-[20px]">{current?.title ?? "All done!"}</p>
        <Link href={`${base}?view=list`} className="flex-none rounded-full bg-white/85 px-3.5 py-2.5 text-[13px] font-bold">Grown-ups</Link>
      </header>

      {news && <NewGame stop={news} next={current} href={`${base}/games/${news.game}?job=${encodeURIComponent(news.id)}`} onClose={closeNews} />}
      {hatching && hatched && <Hatch dino={hatched} href={`${base}/games`} onClose={() => { markSeen(hatchKey); setHatchClosed(true); }} />}
    </main>
  );
}

/** A finished job just opened a game: play it now, or go on to the next picture and play it later. */
function NewGame({ stop, next, href, onClose }: { stop: Stop; next: Stop | null; href: string; onClose: () => void }) {
  const game = gameOf(stop);
  useEffect(() => {
    sound.win();
    const t = setTimeout(() => say(`You opened a game! ${game.name}! Tap the big button to play.`), 500);
    return () => clearTimeout(t);
  }, [game.name]);
  return (
    <div role="dialog" aria-label={`You opened ${game.name}`} className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-[3dvh] overflow-hidden bg-[radial-gradient(circle_at_50%_38%,#2f6b2f,#1a4224_62%)] px-6 py-[max(20px,env(safe-area-inset-top))] text-center text-white">
      <Confetti count={50} />
      <span className="game-pop relative grid h-[36dvh] w-[36dvh] max-h-[340px] max-w-[340px] flex-none place-items-center rounded-full border-[10px] border-white" style={{ background: game.tone }}>
        <span className="h-[64%] w-[64%]"><GameIcon id={game.id} /></span>
      </span>
      <h2 className="display text-[32px] md:text-[48px]">{game.name}</h2>
      <div className="flex w-full max-w-[640px] items-center justify-center gap-5">
        <Link href={href} onClick={onClose} aria-label={`Play ${game.name}`} className="grid h-[120px] min-w-0 flex-1 place-items-center rounded-[36px] bg-volt text-onvolt shadow-[0_9px_0_#cf7420] active:translate-y-[6px] active:shadow-[0_3px_0_#cf7420] md:h-[150px]">
          <Play size={76} fill="currentColor" aria-hidden />
        </Link>
        {next && (
          <button onClick={onClose} aria-label={`Next job: ${next.title}`} className="h-[104px] w-[104px] flex-none rounded-full border-[6px] border-white/80 bg-cover bg-center active:scale-95 md:h-[132px] md:w-[132px]" style={{ backgroundImage: `url(${next.picture})` }} />
        )}
      </div>
    </div>
  );
}
