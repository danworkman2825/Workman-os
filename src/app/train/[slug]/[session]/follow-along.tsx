"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { logTraining, undoTraining } from "@/app/train/actions";
import { Thumb, VideoPlayer } from "@/components/training/video";
import { useTimer } from "@/components/training/use-timer";
import { fmt } from "@/lib/training/engine";
import { moveKey, secondsOf, type Videos } from "@/lib/training/moves";
import type { Item } from "@/lib/training/types";
import type { PlayerProps } from "./player";

const FEEL = [{ v: 2, label: "Easy" }, { v: 4, label: "Just right" }, { v: 6, label: "Hard" }];

/** For kids who don't read yet: a big video, a big clock, one big button. */
export function FollowAlong(props: PlayerProps) {
  const { session, videos, done } = props;
  const router = useRouter();
  const moves = session.blocks.flatMap((b, bi) => b.items.map((item, ii) => ({ k: `${bi}.${ii}`, item })));
  const [at, setAt] = useState(0);
  const [did, setDid] = useState<Set<number>>(new Set());
  const timer = useTimer();
  const over = at >= moves.length;
  const [effort, setEffort] = useState<number | null>(done?.effort ?? null);
  const [hurts, setHurts] = useState(done?.body === "pain");
  const [note, setNote] = useState(done?.note ?? "");
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(props.metrics.map((m) => [m.key, done?.marks[m.key] !== undefined ? String(done.marks[m.key]) : ""])));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { window.scrollTo(0, 0); }, [at]);

  const go = (i: number) => { timer.stop(); setAt(i); };
  const didIt = () => { setDid((s) => new Set(s).add(at)); go(at + 1); };

  function save() {
    setError(null);
    start(async () => {
      const r = await logTraining({ personId: props.personId, sessionKey: session.key, effort, body: hurts ? "pain" : "good", minutes: session.minutes, note, marks });
      if (!r.ok) return setError(r.error);
      const q = new URLSearchParams({ done: session.key });
      if (r.prs.length) q.set("pr", r.prs.join("|"));
      router.push(`/train/${props.slug}?${q}`);
    });
  }

  if (over)
    return (
      <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col items-center gap-6 px-5 pb-28 pt-[max(40px,env(safe-area-inset-top))] text-center">
        <span className="game-pop grid h-[150px] w-[150px] place-items-center rounded-full bg-volt text-onvolt" aria-hidden>
          <svg width="88" height="88" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <div>
          <h1 className="display text-[44px]">You did it!</h1>
          <p className="mt-1.5 text-lg text-muted">{session.title} · {moves.length} {moves.length === 1 ? "move" : "moves"}</p>
        </div>
        <div className="w-full">
          <p className="mb-3 text-xl font-extrabold">How did it feel?</p>
          <div className="grid grid-cols-3 gap-2.5">
            {FEEL.map((f) => (
              <button key={f.v} onClick={() => setEffort(f.v)} aria-pressed={effort === f.v} className={`min-h-[68px] rounded-btn border-2 px-1 text-base font-extrabold ${effort === f.v ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`}>{f.label}</button>
            ))}
          </div>
          <button onClick={() => setHurts(!hurts)} aria-pressed={hurts} className={`mt-2.5 min-h-[52px] w-full rounded-btn border-2 text-base font-extrabold ${hurts ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`}>Something hurts</button>
          {hurts && (
            <label className="mt-2.5 block text-left text-sm font-bold">
              Mom and Dad will get a heads-up. Where does it hurt?
              <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className="mt-1.5 w-full rounded-btn border border-line bg-card px-3 py-3 text-base font-semibold" />
            </label>
          )}
        </div>
        {props.metrics.length > 0 && (
          <div className="w-full rounded-card border border-line bg-card p-4 text-left">
            <p className="text-sm font-extrabold">Grown-up: how many did they get?</p>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {props.metrics.map((m) => (
                <label key={m.key} className="text-xs font-bold text-muted">
                  {m.label}
                  <input inputMode="decimal" value={marks[m.key]} onChange={(e) => setMarks({ ...marks, [m.key]: e.target.value })} placeholder={props.bests[m.key] != null ? `Best ${fmt(m, props.bests[m.key]!)}` : m.how} className="mt-1 w-full rounded-btn border border-line bg-canvas px-3 py-2.5 text-base font-bold text-ink" />
                </label>
              ))}
            </div>
          </div>
        )}
        {error && <p role="alert" className="font-bold">{error}</p>}
        <div className="w-full">
          <button disabled={pending} onClick={save} className="w-full rounded-card bg-volt py-5 text-2xl font-black text-onvolt disabled:opacity-60">{pending ? "Saving…" : "All done"}</button>
          <button onClick={() => { setDid(new Set()); go(0); }} className="mt-2 min-h-[48px] px-4 text-base font-bold text-muted">Do it again</button>
          {done && (
            <button disabled={pending} onClick={() => start(async () => { await undoTraining(props.personId, session.key); router.push(`/train/${props.slug}`); })} className="min-h-[48px] px-4 text-base font-bold text-muted">
              Not done after all
            </button>
          )}
        </div>
      </main>
    );

  return <FollowMove moves={moves} at={at} videos={videos} did={new Set([...did].map((i) => moves[i].k))} onGo={go} onDid={didIt} timer={timer} back={session.title} backHref={`/train/${props.slug}`} editHref={props.editBase} />;
}

/** One move filling the screen: its video, its clock, and "I did it!" */
export function FollowMove(props: {
  moves: { k: string; item: Item }[];
  at: number;
  videos: Videos;
  did: Set<string>;
  onGo: (i: number) => void;
  onDid: () => void;
  timer: ReturnType<typeof useTimer>;
  back: string;
  backHref: string;
  editHref?: string;
}) {
  const { moves, at, videos, did, timer, onGo: go, onDid: didIt } = props;
  const { item } = moves[at];
  const video = videos[moveKey(item.name)];
  const secs = secondsOf(item.dose);
  const pct = timer.running ? timer.left / Math.max(1, timer.total) : 1;
  const C = 2 * Math.PI * 44;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-28 pt-[max(18px,env(safe-area-inset-top))] md:max-w-[1240px] md:px-8">
      <header className="flex items-center justify-between gap-3">
        <Link href={props.backHref} className="eyebrow flex min-h-[44px] items-center">← {props.back}</Link>
        <span className="eyebrow">{at + 1} of {moves.length}</span>
      </header>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.9fr_1fr] md:gap-7">
        <div className="min-w-0">
          {video ? (
            <VideoPlayer key={moves[at].k} video={video} name={item.name} autoStart={at > 0} />
          ) : (
            <div className="grid aspect-video place-items-center rounded-card bg-pine px-6 text-center text-white">
              <div>
                <p className="display text-[34px] md:text-[58px]">{item.name}</p>
                {item.cue && <p className="mt-3 text-lg font-semibold opacity-85 md:text-2xl">{item.cue}</p>}
                {props.editHref && <a href={props.editHref} className="mt-4 inline-block rounded-btn bg-volt px-4 py-3 text-sm font-black text-onvolt">Add a video</a>}
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-col items-center justify-between gap-4 text-center">
          <div>
            <h1 className={`display text-[30px] md:text-[34px] ${video ? "" : "sr-only"}`}>{item.name}</h1>
            {secs && <p className="mt-1.5 text-lg font-semibold text-muted">{item.dose}</p>}
          </div>
          <button
            type="button"
            disabled={!secs}
            onClick={() => (timer.running ? timer.stop() : secs && timer.start(secs))}
            aria-label={secs ? (timer.running ? `${timer.left} seconds left. Tap to stop` : `Start the ${secs} second clock`) : item.dose}
            className="relative h-[180px] w-[180px] md:h-[200px] md:w-[200px]"
          >
            <svg viewBox="0 0 100 100" aria-hidden>
              <circle cx="50" cy="50" r="44" fill="var(--wos-card)" stroke="var(--wos-ring)" strokeWidth="8" />
              {secs && <circle cx="50" cy="50" r="44" fill="none" stroke="var(--color-volt)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 50 50)" />}
            </svg>
            <span className="absolute inset-0 grid place-items-center px-7">
              {secs ? (
                <span>
                  <span className="display block text-[58px]">{timer.running ? timer.left : secs}</span>
                  <span className="text-sm font-extrabold">{timer.running ? "Go!" : "Tap to start"}</span>
                </span>
              ) : (
                <span className={`display ${item.dose.length > 14 ? "text-[19px]" : "text-[27px]"}`}>{item.dose}</span>
              )}
            </span>
          </button>
          <button onClick={didIt} className="w-full rounded-[20px] bg-volt py-6 text-[28px] font-black text-onvolt active:scale-[0.98]">I did it!</button>
        </div>
      </div>
      <ol className="flex gap-2.5 overflow-x-auto pb-1" aria-label="All moves">
        {moves.map((m, i) => (
          <li key={m.k} className="w-[104px] flex-none md:w-0 md:min-w-[120px] md:flex-1 md:max-w-[200px]">
            <button onClick={() => go(i)} aria-label={m.item.name} aria-current={i === at ? "step" : undefined} className={`relative block w-full rounded-[14px] border-4 ${i === at ? "border-volt" : "border-transparent"}`}>
              <Thumb video={videos[moveKey(m.item.name)]} n={i + 1} className={`w-full ${did.has(m.k) ? "opacity-45" : ""}`} play={false} />
              {did.has(m.k) && <span className="absolute inset-0 grid place-items-center text-3xl font-black" aria-hidden>✓</span>}
            </button>
            <p className={`mt-1 line-clamp-2 text-center text-xs font-extrabold leading-tight ${i === at ? "" : "text-muted"}`}>{m.item.name}</p>
          </li>
        ))}
      </ol>
      {item.parent && <p className="rounded-[12px] bg-soft px-3.5 py-3 text-sm"><b className="text-[10px] font-extrabold uppercase tracking-[0.12em]">Parent&apos;s job </b>{item.parent}</p>}
    </main>
  );
}
