"use client";

import { useEffect } from "react";
import { Thumb, VideoPlayer } from "@/components/training/video";
import { useTimer } from "@/components/training/use-timer";
import { clock, moveKey, secondsOf, setsOf, type Videos } from "@/lib/training/moves";
import type { Item } from "@/lib/training/types";

export type Move = { k: string; item: Item; block: string };

/** One move at a time for the bigger kids: its video, how to do it, and a circle to tap for each set. */
export function MoveView(props: {
  moves: Move[];
  at: number;
  videos: Videos;
  sets: Record<string, number>;
  onSets: (k: string, n: number) => void;
  onGo: (i: number) => void;
  onClose: () => void;
  onFinish: () => void;
  title: string;
  editHref?: string;
  /** What the way back says, when it isn't the workout's name. */
  back?: string;
}) {
  const { moves, at, videos, sets } = props;
  const { k, item, block } = moves[at];
  const timer = useTimer();
  const video = videos[moveKey(item.name)];
  const total = setsOf(item.dose);
  const secs = secondsOf(item.dose);
  const done = Math.min(sets[k] ?? 0, total);

  const go = (i: number) => { timer.stop(); props.onGo(i); };
  // Skip past anything already done, and only finish once nothing is left after this one.
  const isDone = (i: number) => (sets[moves[i].k] ?? 0) >= setsOf(moves[i].item.dose);
  const after = moves.findIndex((_, i) => i > at && !isDone(i));
  const last = after < 0;
  const next = () => {
    if (done < total) props.onSets(k, total);
    if (last) props.onFinish();
    else go(after);
  };
  useEffect(() => { window.scrollTo(0, 0); }, [at]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-28 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <header className="flex min-h-[44px] items-center justify-between gap-3">
        <button onClick={props.onClose} className="eyebrow min-h-[44px]">← {props.back ?? props.title}</button>
        <span className="eyebrow">Move {at + 1} of {moves.length}</span>
      </header>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[1.35fr_1fr] md:gap-7">
        <div className="min-w-0">
          {video ? (
            <VideoPlayer key={k} video={video} name={item.name} />
          ) : (
            <div className="grid aspect-video place-items-center rounded-card bg-pine px-6 text-center text-white">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-75">{block}</p>
                <p className="display mt-2 text-[34px] md:text-[48px]">{item.dose}</p>
                {props.editHref && <a href={props.editHref} className="mt-4 inline-block rounded-btn bg-volt px-4 py-3 text-sm font-black text-onvolt">Add a video</a>}
              </div>
            </div>
          )}
          <ol className="mt-4 hidden gap-2.5 overflow-x-auto pb-1 md:flex" aria-label="All moves">
            {moves.map((m, i) => (
              <li key={m.k} className="w-[104px] flex-none">
                <button onClick={() => go(i)} aria-current={i === at ? "step" : undefined} className={`block w-full rounded-[13px] border-[3px] p-0.5 ${i === at ? "border-volt" : "border-transparent"}`}>
                  <Thumb video={videos[moveKey(m.item.name)]} n={i + 1} className="w-full" play={false} />
                </button>
                <p className={`mt-1 line-clamp-2 text-center text-[11px] font-bold leading-tight ${i === at ? "" : "text-muted"}`}>{(sets[m.k] ?? 0) >= setsOf(m.item.dose) ? "✓ " : ""}{m.item.name}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <p className="eyebrow">{block}</p>
            <h1 className="display mt-1 text-[30px] md:text-[36px]">{item.name}</h1>
            <p className="mt-1.5 text-lg font-extrabold">{item.dose}</p>
            {item.cue && <p className="mt-1.5 text-base text-muted">{item.cue}</p>}
          </div>
          {item.parent && (
            <p className="rounded-[12px] bg-soft px-3.5 py-3 text-sm">
              <b className="text-[10px] font-extrabold uppercase tracking-[0.12em]">Parent&apos;s job </b>
              {item.parent}
            </p>
          )}

          <section className="rounded-card border border-line bg-card p-4">
            <p className="text-sm font-extrabold">{total > 1 ? "Tap each time you finish one" : "Tap when you've done it"}</p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {Array.from({ length: total }, (_, i) => {
                const on = i < done;
                return (
                  <button
                    key={i}
                    onClick={() => props.onSets(k, done === i + 1 ? i : i + 1)}
                    aria-pressed={on}
                    aria-label={`Number ${i + 1}`}
                    className={`grid h-[52px] w-[52px] place-items-center rounded-full border-[2.5px] text-lg font-extrabold ${on ? "border-inv bg-inv text-oninv" : "border-ring"}`}
                  >
                    {on ? "✓" : i + 1}
                  </button>
                );
              })}
            </div>
          </section>

          {timer.running ? (
            <button onClick={timer.stop} className="relative overflow-hidden rounded-btn bg-inv py-4 text-oninv" aria-live="polite">
              <i className="absolute inset-y-0 left-0 bg-white/20" style={{ width: `${(timer.left / Math.max(1, timer.total)) * 100}%` }} />
              <span className="relative font-display text-2xl font-extrabold">{timer.left === 0 ? "Time!" : clock(timer.left)}</span>
              <span className="relative ml-2 text-xs font-bold">tap to stop</span>
            </button>
          ) : (
            (secs || item.rest) && (
              <div className="flex gap-2.5">
                {secs && <button onClick={() => timer.start(secs)} className="flex-1 rounded-btn border-2 border-ink bg-card px-3 py-3.5 text-sm font-black">Time it {clock(secs)}</button>}
                {item.rest && <button onClick={() => timer.start(item.rest!)} className="flex-1 rounded-btn border border-ring bg-card px-3 py-3.5 text-sm font-black">Rest {clock(item.rest)}</button>}
              </div>
            )
          )}

          <div className="flex gap-2.5">
            {at > 0 && <button onClick={() => go(at - 1)} className="rounded-btn border border-ring bg-card px-5 py-4 text-sm font-black">Back</button>}
            <button onClick={next} className="flex-1 rounded-btn bg-volt py-4 text-base font-black text-onvolt">{last ? "Finish" : "Next move"}</button>
          </div>
        </div>
      </div>
    </main>
  );
}
