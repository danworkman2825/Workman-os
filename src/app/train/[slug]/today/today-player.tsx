"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { finishToday, undoToday } from "@/app/train/actions";
import { useTimer } from "@/components/training/use-timer";
import { fmt } from "@/lib/training/engine";
import { moveKey, setsOf, type Videos } from "@/lib/training/moves";
import type { Metric, Session } from "@/lib/training/types";
import { FollowMove } from "../[session]/follow-along";
import { MoveView } from "../[session]/move-view";

const FEEL = [{ v: 2, label: "Easy" }, { v: 4, label: "Just right" }, { v: 6, label: "Hard" }];

type Props = {
  personId: string;
  slug: string;
  /** Where Close and All done lead: the training page, or a little one's own trail. */
  home: string;
  date: string;
  session: Session;
  parts: { title: string; keys: string[]; done: boolean; logged: boolean }[];
  doneKeys: string[];
  /** First move of the part that was tapped. */
  startKey: string | null;
  metrics: Metric[];
  bests: Record<string, number | null>;
  videos: Videos;
  followAlong: boolean;
  /** For a parent: where each move's workout is changed, by move. */
  editLinks: Record<string, string>;
};

/** Today's whole workout, one move at a time, then one Save. Ticks stay on this device, so a break is fine. */
export function TodayPlayer(props: Props) {
  const { parts, session, videos } = props;
  const router = useRouter();
  const { home } = props;
  const storeKey = `wos-train-${props.personId}-today-${props.date}`;
  const moves = session.blocks.flatMap((b, bi) => b.items.map((item, ii) => ({ k: `${bi}.${ii}`, item, block: b.title })));
  const nextOpen = (ticks: Set<string>, from = 0) => {
    const after = moves.findIndex((m, i) => i >= from && !ticks.has(m.k));
    return after >= 0 ? after : moves.findIndex((m) => !ticks.has(m.k));
  };
  const from = Math.max(0, moves.findIndex((m) => m.k === props.startKey));

  const [ticks, setTicks] = useState(() => new Set(props.doneKeys));
  const [sets, setSets] = useState<Record<string, number>>({});
  /** The move on screen, or -1 for the finish. */
  const [at, setAt] = useState(() => nextOpen(new Set(props.doneKeys), from));
  const hydrated = useRef(false);
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? "[]") as string[];
      const all = new Set([...props.doneKeys, ...saved.filter((k) => moves.some((m) => m.k === k))]);
      if (all.size > props.doneKeys.length) {
        // Pick up where they left off on this device; the server can't know these ticks.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTicks(all);
        setAt(nextOpen(all, from));
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);
  const change = (next: Set<string>) => {
    setTicks(next);
    try { localStorage.setItem(storeKey, JSON.stringify([...next])); } catch {}
  };
  const tick = (k: string, on: boolean) => {
    const next = new Set(ticks);
    if (on) next.add(k);
    else next.delete(k);
    change(next);
    return next;
  };

  const timer = useTimer();
  const [effort, setEffort] = useState<number | null>(null);
  const [hurts, setHurts] = useState(false);
  const [note, setNote] = useState("");
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => { window.scrollTo(0, 0); }, [at]);
  const go = (i: number) => { timer.stop(); setAt(i); };

  const back = "Today";
  if (at >= 0 && props.followAlong)
    return (
      <FollowMove
        moves={moves} at={at} videos={videos} did={ticks} timer={timer} onGo={go} back={back} backHref={home}
        onDid={() => { const next = tick(moves[at].k, true); go(moves.findIndex((m, i) => i > at && !next.has(m.k))); }}
        editHref={props.editLinks[moveKey(moves[at].item.name)]}
      />
    );
  if (at >= 0)
    return (
      <MoveView
        moves={moves} at={at} videos={videos} onGo={go} title={session.title} back={back}
        sets={Object.fromEntries(moves.map((m) => [m.k, ticks.has(m.k) ? setsOf(m.item.dose) : sets[m.k] ?? 0]))}
        onSets={(k, n) => { setSets((s) => ({ ...s, [k]: n })); tick(k, n >= setsOf(moves.find((m) => m.k === k)!.item.dose)); }}
        onClose={() => router.push(home)}
        onFinish={() => setAt(-1)}
        editHref={props.editLinks[moveKey(moves[at].item.name)]}
      />
    );

  const allSaved = parts.every((p) => p.done);
  const left = parts.map((p) => ({ title: p.title, n: p.done ? 0 : p.keys.filter((k) => !ticks.has(k)).length })).filter((p) => p.n);
  // Only ask how it felt about training that's about to be logged.
  const logging = parts.some((p) => p.logged && !p.done && p.keys.every((k) => ticks.has(k)));

  function save() {
    setError(null);
    start(async () => {
      const r = await finishToday({ personId: props.personId, date: props.date, ticked: [...ticks], effort, body: hurts ? "pain" : logging ? "good" : null, note, marks });
      if (!r.ok) return setError(r.error);
      const q = new URLSearchParams({ done: "today" });
      if (r.prs.length) q.set("pr", r.prs.join("|"));
      router.push(`${home}?${q}`);
    });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col items-center gap-6 px-5 pb-28 pt-[max(40px,env(safe-area-inset-top))] text-center">
      {!left.length && (
        <span className="game-pop grid h-[130px] w-[130px] place-items-center rounded-full bg-volt text-onvolt" aria-hidden>
          <svg width="76" height="76" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      )}
      <div>
        <h1 className="display text-[44px]">{left.length ? "Nice work so far" : "You did it!"}</h1>
        <p className="mt-1.5 text-lg text-muted">
          {left.length ? `Still to do: ${left.map((p) => `${p.title} (${p.n} ${p.n === 1 ? "move" : "moves"})`).join(", ")}` : allSaved ? "Today's workout is saved." : `All ${moves.length} ${moves.length === 1 ? "move" : "moves"} done.`}
        </p>
      </div>
      {left.length > 0 && <button onClick={() => go(nextOpen(ticks))} className="w-full rounded-card bg-volt py-5 text-2xl font-black text-onvolt">Keep going</button>}

      {logging && (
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
      )}
      {logging && props.metrics.length > 0 && (
        <div className="w-full rounded-card border border-line bg-card p-4 text-left">
          <p className="text-sm font-extrabold">{props.followAlong ? "Grown-up: how many did they get?" : "Your best tries"}</p>
          <p className="text-[13px] text-muted">Leave it blank if you didn&apos;t count.</p>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            {props.metrics.map((m) => (
              <label key={m.key} className="text-xs font-bold text-muted">
                {m.label}
                <input inputMode="decimal" value={marks[m.key] ?? ""} onChange={(e) => setMarks({ ...marks, [m.key]: e.target.value })} placeholder={props.bests[m.key] != null ? `Best ${fmt(m, props.bests[m.key]!)}` : m.unit === "in" ? "inches" : m.unit === "s" ? "seconds" : m.unit === "ft" ? "feet" : "how many"} className="mt-1 w-full rounded-btn border border-line bg-canvas px-3 py-2.5 text-base font-bold text-ink" />
              </label>
            ))}
          </div>
        </div>
      )}

      {error && <p role="alert" className="font-bold">{error}</p>}
      <div className="w-full">
        {allSaved ? (
          <button onClick={() => router.push(home)} className="w-full rounded-card bg-volt py-5 text-2xl font-black text-onvolt">Back</button>
        ) : (
          <button disabled={pending} onClick={save} className={left.length ? "min-h-[56px] w-full rounded-card border-2 border-ring bg-card text-lg font-extrabold disabled:opacity-60" : "w-full rounded-card bg-volt py-5 text-2xl font-black text-onvolt disabled:opacity-60"}>
            {pending ? "Saving…" : left.length ? "Save what I finished" : "All done"}
          </button>
        )}
        <button onClick={() => go(0)} className="mt-2 min-h-[48px] px-4 text-base font-bold text-muted">Look at the moves again</button>
        {props.doneKeys.length > 0 && (
          <button
            disabled={pending}
            onClick={() => start(async () => { await undoToday(props.personId); try { localStorage.removeItem(storeKey); } catch {} router.push(home); })}
            className="min-h-[48px] px-4 text-base font-bold text-muted"
          >
            Not done after all
          </button>
        )}
      </div>
    </main>
  );
}
