"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteSet, discardSession, finishSession, logSet, restartClock } from "../../actions";
import { fmtTime, type GymSession, type SetRow } from "@/lib/gym/progress";
import { FinishSheet } from "./logger";

type Segment = { key: string; label: string; meters?: number; reps?: number; weight?: number };

/** Big-button split timer for Hyrox simulations and race day: run, station, run, station... */
export function SimRunner({ session, sets, segments, ghost }: { session: GymSession; sets: SetRow[]; segments: Segment[]; ghost: number[] }) {
  const router = useRouter();
  const [splits, setSplits] = useState<number[]>(() => sets.filter((s) => s.setNo === 1).sort((a, b) => a.exOrder - b.exOrder).map((s) => s.seconds ?? 0));
  const [goAt, setGoAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [finishing, setFinishing] = useState(false);
  const [pending, start] = useTransition();
  const flag = `wos-sim-${session.id}`;

  useEffect(() => {
    // Resume a running clock after a reload or a locked phone.
    const resume = setTimeout(() => {
      if (splits.length > 0 || localStorage.getItem(flag)) setGoAt(new Date(session.startedAt).getTime());
    }, 0);
    const t = setInterval(() => setNow(Date.now()), 200);
    let lock: { release: () => Promise<void> } | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (navigator as any).wakeLock?.request("screen").then((l: typeof lock) => (lock = l)).catch(() => {});
    return () => {
      clearInterval(t);
      clearTimeout(resume);
      lock?.release().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const total = goAt ? Math.max(0, Math.round((now - goAt) / 1000)) : 0;
  const used = splits.reduce((a, b) => a + b, 0);
  const current = splits.length;
  const done = current >= segments.length;
  const segNow = done ? 0 : Math.max(0, total - used);
  const seg = segments[current];
  const ghostSoFar = ghost.slice(0, current).reduce((a, b) => a + b, 0);
  const delta = ghost.length >= current && current > 0 ? used - ghostSoFar : null;

  function go() {
    localStorage.setItem(flag, "1");
    setGoAt(Date.now());
    start(() => restartClock(session.id));
  }
  function split() {
    if (!goAt || done) return;
    const secs = Math.max(1, Math.round((Date.now() - goAt) / 1000) - used);
    const s = segments[current];
    setSplits((x) => [...x, secs]);
    navigator.vibrate?.(60);
    logSet(session.id, { exerciseKey: s.key, exOrder: current, setNo: 1, weight: s.weight ?? null, reps: s.reps ?? null, meters: s.meters ?? null, seconds: secs, rpe: null }).catch(() => {});
    if (current + 1 >= segments.length) {
      localStorage.removeItem(flag);
      setFinishing(true);
    }
  }
  function undo() {
    if (!current) return;
    const o = current - 1;
    setSplits((x) => x.slice(0, -1));
    start(() => deleteSet(session.id, o, 1));
  }

  const spec = (s: Segment) => [s.meters ? `${s.meters} m` : null, s.reps ? `${s.reps} reps` : null, s.weight ? `${s.weight} lb` : null].filter(Boolean).join(" @ ");

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col bg-[#111214] text-white">
      <div className="flex items-center justify-between px-5 pt-[max(14px,env(safe-area-inset-top))]">
        <button onClick={() => router.push("/gym")} className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a9ca1]">← Gym</button>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a9ca1]">{session.title}</p>
        <button onClick={() => setFinishing(true)} className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a9ca1]">End</button>
      </div>

      <section className="px-5 pt-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9a9ca1]">Total</p>
        <p className="display text-[64px] tabular-nums leading-none">{fmtTime(done ? used : total)}</p>
        {delta !== null && (
          <p className="mt-1 text-sm font-bold">
            <span className={`rounded-[6px] px-1.5 py-0.5 ${delta <= 0 ? "bg-volt text-onvolt" : "bg-white/10"}`}>
              {delta <= 0 ? "−" : "+"}{fmtTime(Math.abs(delta))}
            </span>{" "}
            <span className="text-[#9a9ca1]">vs last time</span>
          </p>
        )}
      </section>

      {!done && seg && (
        <section className="px-5 pt-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9a9ca1]">Now · {current + 1} of {segments.length}</p>
          <p className="display mt-1 text-[40px]">{seg.label}</p>
          <p className="text-sm font-semibold text-[#D6D7D9]">{spec(seg)}</p>
          {goAt && <p className="display mt-2 text-[44px] tabular-nums text-[#D6D7D9]">{fmtTime(segNow)}</p>}
          {ghost[current] ? <p className="text-xs font-semibold text-[#9a9ca1]">Last time {fmtTime(ghost[current])}</p> : null}
        </section>
      )}

      <section className="mt-6 flex-1 overflow-y-auto px-5">
        <ol>
          {segments.map((s, i) => (
            <li key={i} className={`flex items-baseline justify-between border-b border-white/10 py-2 text-sm ${i === current ? "font-extrabold text-white" : i < current ? "text-[#D6D7D9]" : "text-[#6b6d72]"}`}>
              <span>{s.label} <span className="text-xs font-medium text-[#9a9ca1]">{spec(s)}</span></span>
              <span className="tabular-nums">
                {i < current ? fmtTime(splits[i]) : ghost[i] ? <span className="text-[#6b6d72]">{fmtTime(ghost[i])}</span> : ""}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="sticky bottom-0 flex gap-2 bg-[#111214] px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        {current > 0 && !done && (
          <button onClick={undo} className="h-20 rounded-btn border border-white/25 px-4 text-xs font-black uppercase">Undo</button>
        )}
        {!goAt ? (
          <button onClick={go} className="h-20 flex-1 rounded-btn bg-volt text-[28px] font-black uppercase italic text-onvolt">Go</button>
        ) : done ? (
          <button onClick={() => setFinishing(true)} className="h-20 flex-1 rounded-btn bg-volt text-xl font-black uppercase italic text-onvolt">Finish</button>
        ) : (
          <button onClick={split} className="h-20 flex-1 rounded-btn bg-volt text-xl font-black uppercase italic text-onvolt">
            {current + 1 < segments.length ? `Done · ${segments[current + 1].label} next` : "Done · finish line"}
          </button>
        )}
      </div>

      {finishing && (
        <div className="text-ink">
          <FinishSheet
            busy={pending}
            sets={splits.length}
            onCancel={() => setFinishing(false)}
            onDiscard={() => start(() => discardSession(session.id))}
            onFinish={(feel, notes) =>
              start(async () => {
                localStorage.removeItem(flag);
                await finishSession(session.id, feel, notes);
                router.refresh();
              })
            }
          />
        </div>
      )}
    </main>
  );
}
