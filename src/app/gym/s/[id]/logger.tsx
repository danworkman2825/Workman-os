"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteSet, discardSession, finishSession, logSet, updateItems, type FinishExtras } from "../../actions";
import { Thumb, VideoPlayer } from "@/components/training/video";
import { CATEGORY_LABEL, exercise, type Category } from "@/lib/gym/library";
import { fmtPace } from "@/lib/gym/program";
import { fmtTime, itemName, plates, targetText, warmups, type GymSession, type SessionItem, type SetRow } from "@/lib/gym/progress";
import { BODY_LABEL, fmt } from "@/lib/training/engine";
import type { Videos } from "@/lib/training/moves";
import type { Metric } from "@/lib/training/types";

type Vals = { weight: string; reps: string; meters: string; time: string };
type Logged = { weight: number | null; reps: number | null; meters: number | null; seconds: number | null; isPr: boolean; state: "saving" | "saved" | "error" };
type Last = Record<string, { weight: number | null; reps: number | null; meters: number | null; seconds: number | null }[]>;
type Lib = { key: string; name: string; category: Category }[];

const k = (o: number, n: number) => `${o}-${n}`;
const num = (s: string) => {
  const v = Number(s.replace(/[^\d.]/g, ""));
  return s.trim() === "" || !Number.isFinite(v) ? null : v;
};
/** "4:05" or "245" (seconds) or "1:02:30" -> seconds */
function parseTime(s: string) {
  const t = s.trim();
  if (!t) return null;
  const p = t.split(":").map(Number);
  if (p.some((x) => !Number.isFinite(x))) return null;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0];
}
const restFor = (seconds: number) => ({ endsAt: Date.now() + seconds * 1000, total: seconds });
const FEEL = ["Rough", "Heavy", "Solid", "Strong", "Flying"];

/** Extra questions for a kid's workout: what the parents' training page shows, and any tests in it. */
export type Athletic = { metrics: Metric[]; bests: Record<string, number | null>; marks: Record<string, string>; body: string | null; effort: number | null };

export function Logger({ session, sets, last, library, home = "/gym", videos = {}, athletic }: { session: GymSession; sets: SetRow[]; last: Last; library: Lib; home?: string; videos?: Videos; athletic?: Athletic }) {
  const router = useRouter();
  const [items, setItems] = useState<(SessionItem & { hidden?: boolean })[]>(session.items);
  const [logged, setLogged] = useState<Map<string, Logged>>(
    () => new Map(sets.map((r) => [k(r.exOrder, r.setNo), { weight: r.weight, reps: r.reps, meters: r.meters, seconds: r.seconds, isPr: r.isPr, state: "saved" as const }])),
  );
  const [drafts, setDrafts] = useState<Map<string, Vals>>(new Map());
  const [editing, setEditing] = useState<Set<string>>(new Set());
  const [rest, setRest] = useState<{ endsAt: number; total: number } | null>(null);
  const [watch, setWatch] = useState<{ key: string; at: number } | null>(null);
  const [picker, setPicker] = useState<{ swap?: number } | null>(null);
  const [watching, setWatching] = useState<number | null>(null);
  const [finishError, setFinishError] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [pending, start] = useTransition();
  const buzzed = useRef(false);

  // Clock, and keep the screen awake mid-workout.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    let lock: { release: () => Promise<void> } | null = null;
    const ask = async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        lock = await (navigator as any).wakeLock?.request("screen");
      } catch {}
    };
    ask();
    const vis = () => document.visibilityState === "visible" && ask();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
      lock?.release().catch(() => {});
    };
  }, []);

  const restLeft = rest ? Math.ceil((rest.endsAt - now) / 1000) : 0;
  useEffect(() => {
    if (rest && restLeft <= 0 && !buzzed.current) {
      buzzed.current = true;
      navigator.vibrate?.([200, 100, 200]);
    }
  }, [rest, restLeft]);

  const total = useMemo(() => items.reduce((n, it) => n + (it.hidden ? 0 : it.sets), 0), [items]);
  const doneCount = [...logged.values()].filter((l) => l.state !== "error").length;

  function persistItems(next: typeof items) {
    setItems(next);
    start(() => updateItems(session.id, next));
  }

  /** Default inputs for a set: what you just did on the previous set, else the target. */
  function defaults(o: number, n: number): Vals {
    const it = items[o];
    const prev = logged.get(k(o, n - 1));
    const lastTime = last[it.key]?.[n - 1] ?? last[it.key]?.[0];
    const w = prev?.weight ?? it.weight ?? lastTime?.weight ?? null;
    return {
      weight: w != null ? String(w) : "",
      reps: String(prev?.reps ?? it.reps ?? it.repsTop ?? ""),
      meters: String(prev?.meters ?? it.meters ?? ""),
      time: it.seconds && !it.meters ? fmtTime(it.seconds) : "",
    };
  }
  const valsFor = (o: number, n: number) => drafts.get(k(o, n)) ?? (logged.has(k(o, n)) ? fromLogged(logged.get(k(o, n))!) : defaults(o, n));
  const setVal = (o: number, n: number, field: keyof Vals, v: string) =>
    setDrafts((m) => new Map(m).set(k(o, n), { ...valsFor(o, n), [field]: v }));

  function save(o: number, n: number) {
    const it = items[o];
    const ex = exercise(it.key);
    const v = valsFor(o, n);
    const row = {
      weight: ex.measure === "distance" || ex.measure === "time" ? null : num(v.weight),
      reps: ex.measure === "load" || ex.measure === "body" ? num(v.reps) : null,
      meters: ex.measure === "distance" || ex.measure === "carry" ? num(v.meters) : null,
      seconds: ex.measure === "distance" || ex.measure === "time" || ex.measure === "carry" ? parseTime(v.time) : null,
    };
    // Whole meters and seconds are what gets stored.
    if (row.meters !== null) row.meters = Math.round(row.meters);
    if (row.seconds !== null) row.seconds = Math.round(row.seconds);
    const key = k(o, n);
    setLogged((m) => new Map(m).set(key, { ...row, isPr: false, state: "saving" }));
    setEditing((s) => {
      const c = new Set(s);
      c.delete(key);
      return c;
    });
    if (it.rest > 0) {
      buzzed.current = false;
      setRest(restFor(it.rest));
    }
    logSet(session.id, { exerciseKey: it.key, exOrder: o, setNo: n, rpe: null, ...row })
      .then((r) => setLogged((m) => new Map(m).set(key, { ...row, isPr: r.isPr, state: "saved" })))
      .catch(() => setLogged((m) => new Map(m).set(key, { ...row, isPr: false, state: "error" })));
  }

  function unlog(o: number, n: number) {
    const key = k(o, n);
    setLogged((m) => {
      const c = new Map(m);
      c.delete(key);
      return c;
    });
    setEditing((s) => {
      const c = new Set(s);
      c.delete(key);
      return c;
    });
    start(() => deleteSet(session.id, o, n));
  }

  function toggleWatch(o: number, n: number) {
    const key = k(o, n);
    if (watch?.key === key) {
      const secs = Math.round((Date.now() - watch.at) / 1000);
      setVal(o, n, "time", fmtTime(secs));
      setWatch(null);
    } else setWatch({ key, at: Date.now() });
  }

  const elapsed = Math.max(0, Math.round((now - new Date(session.startedAt).getTime()) / 1000));
  const visible = items.map((it, o) => ({ it, o })).filter(({ it }) => !it.hidden);
  const blocks = [...new Set(visible.map(({ it }) => it.block))];

  /** Warm-ups and stretches in a block that are one tap each and not done yet. */
  const quick = (b: string) => visible.filter(({ it, o }) => it.block === b && it.sets === 1 && exercise(it.key).measure === "check" && !logged.has(k(o, 1)));

  function checkAll(b: string) {
    for (const { o } of quick(b)) save(o, 1);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col pb-40">
      {/* Top bar */}
      <div className="sticky top-0 z-20 border-b border-line bg-canvas/95 px-5 pb-3 pt-[max(14px,env(safe-area-inset-top))] backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <button onClick={() => router.push(home)} className="eyebrow">← Gym</button>
          <span className="font-mono text-sm font-bold tabular-nums">{fmtTime(elapsed)}</span>
          <button onClick={() => setFinishing(true)} className="rounded-btn bg-inv px-4 py-2 text-xs font-black text-oninv">Finish</button>
        </div>
        <div className="mt-2 flex items-end justify-between gap-3">
          <h1 className="display text-[28px]">{session.title}</h1>
          <span className="text-xs font-bold text-muted">{doneCount}/{total} sets</span>
        </div>
        <div className="mt-2 h-[4px] overflow-hidden rounded bg-ring">
          <div className="h-full bg-ink transition-all" style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }} />
        </div>
      </div>

      <div className="flex flex-col gap-3 px-4 pt-4">
        {visible.length === 0 && (
          <p className="rounded-card border border-dashed border-line p-6 text-center text-sm font-semibold text-muted">Add your first exercise below.</p>
        )}
        {blocks.map((b) => (
          <section key={b} className="flex flex-col gap-3">
            <div className="flex items-center justify-between px-1 pt-1">
              <p className="eyebrow">{b}</p>
              {quick(b).length > 1 && (
                <button onClick={() => checkAll(b)} className="min-h-9 rounded-btn px-2 text-xs font-extrabold text-muted underline underline-offset-4">Check all</button>
              )}
            </div>
            {visible.filter(({ it }) => it.block === b).map(({ it, o }) => {
              const ex = exercise(it.key);
              const loggedHere = Array.from({ length: it.sets }, (_, i) => logged.has(k(o, i + 1))).filter(Boolean).length;
              const lastSets = last[it.key];
              const draftW = num(valsFor(o, Math.min(it.sets, loggedHere + 1)).weight);
              const video = it.move ? videos[it.move] : undefined;
              const taps = ex.measure === "check";
              const isMain = ex.barbell && b === "Strength" && it.weight;
              return (
                <article key={o} className={`rounded-card border bg-card ${loggedHere === it.sets ? "border-line opacity-80" : "border-line"}`}>
                  {video && watching === o && <div className="p-2 pb-0"><VideoPlayer video={video} name={itemName(it)} autoStart /></div>}
                  <header className="flex items-start justify-between gap-2 px-4 pt-3.5">
                    {video && watching !== o && (
                      <button onClick={() => setWatching(o)} aria-label={`Watch: ${itemName(it)}`} className="mr-1 flex-none"><Thumb video={video} n={o + 1} className="w-[84px]" /></button>
                    )}
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[17px] font-extrabold leading-tight">{itemName(it)}</h2>
                      <p className="mt-0.5 text-[13px] font-bold">{targetText(it)}{it.rpe ? ` · RPE ${it.rpe}` : ""}</p>
                      {it.why && <p className="mt-0.5 text-[11px] font-semibold text-muted">{it.why}</p>}
                    </div>
                    <details className="relative flex-none">
                      <summary className="list-none rounded-btn border border-line px-2.5 py-1.5 text-xs font-bold text-muted" aria-label="Exercise options">•••</summary>
                      <div className="absolute right-0 z-10 mt-1 flex w-40 flex-col rounded-[10px] border border-line bg-card p-1 shadow-lg">
                        {loggedHere === 0 && <button onClick={() => setPicker({ swap: o })} className="rounded-[6px] px-3 py-2 text-left text-sm font-bold hover:bg-soft">Swap exercise</button>}
                        <button onClick={() => persistItems(items.map((x, i) => (i === o ? { ...x, sets: Math.max(1, x.sets - 1) } : x)))} className="rounded-[6px] px-3 py-2 text-left text-sm font-bold hover:bg-soft">Remove a set</button>
                        {loggedHere === 0 && <button onClick={() => persistItems(items.map((x, i) => (i === o ? { ...x, hidden: true } : x)))} className="rounded-[6px] px-3 py-2 text-left text-sm font-bold text-muted hover:bg-soft">Skip exercise</button>}
                      </div>
                    </details>
                  </header>

                  {(it.note || ex.cue) && <p className="px-4 pt-1.5 text-[12px] font-medium text-muted">{it.note ?? ex.cue}</p>}
                  {lastSets && !taps && (
                    <p className="px-4 pt-1 text-[11px] font-semibold text-muted">
                      Last time: {lastSets.map((s) => (s.weight ? `${s.weight}x${s.reps ?? ""}` : s.reps ? `${s.reps}` : s.seconds ? fmtTime(s.seconds) : `${s.meters ?? ""}m`)).join(", ")}
                    </p>
                  )}
                  {isMain && loggedHere === 0 && warmups(it.weight!).length > 0 && (
                    <p className="px-4 pt-1 text-[11px] font-semibold text-muted">Warm up: {warmups(it.weight!).map((w) => `${w.weight}x${w.reps}`).join(" · ")}</p>
                  )}
                  {ex.barbell && draftW ? (
                    <p className="px-4 pt-1 text-[11px] font-bold text-muted">
                      Plates per side: {plates(draftW).length ? plates(draftW).join(" + ") : "empty bar"}
                    </p>
                  ) : null}

                  {taps ? (
                    <ol className="flex flex-wrap gap-2 px-4 pb-3.5 pt-3">
                      {Array.from({ length: it.sets }, (_, i) => i + 1).map((n) => {
                        const done = logged.get(k(o, n));
                        return (
                          <li key={n} className={it.sets === 1 ? "w-full" : ""}>
                            <button
                              onClick={() => (done && done.state !== "error" ? unlog(o, n) : save(o, n))}
                              aria-pressed={Boolean(done)}
                              aria-label={`${itemName(it)}${it.sets > 1 ? `, set ${n}` : ""} done`}
                              className={`grid h-11 place-items-center rounded-btn text-sm font-black ${it.sets === 1 ? "w-full" : "w-11"} ${done?.state === "error" ? "border-2 border-red-600 text-red-600" : done ? "bg-inv text-oninv" : "border-2 border-ink"}`}
                            >
                              {done?.state === "error" ? "!" : done ? <Check /> : it.sets === 1 ? "Done" : n}
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                  <ol className="mt-2 px-2 pb-2">
                    {Array.from({ length: it.sets }, (_, i) => i + 1).map((n) => {
                      const key = k(o, n);
                      const done = logged.get(key);
                      const open = !done || editing.has(key);
                      const v = valsFor(o, n);
                      return (
                        <li key={n} className={`flex items-center gap-2 rounded-[10px] px-2 py-1.5 ${done && !open ? "" : ""}`}>
                          <span className="w-5 flex-none text-center text-xs font-black text-muted">{n}</span>
                          {open ? (
                            <>
                              <Inputs measure={ex.measure} v={v} set={(f, val) => setVal(o, n, f, val)} perSide={it.perSide} />
                              {(ex.measure === "distance" || ex.measure === "time") && (
                                <button onClick={() => toggleWatch(o, n)} className={`h-11 flex-none rounded-btn px-2.5 text-[11px] font-black ${watch?.key === key ? "bg-volt text-onvolt" : "border border-line"}`}>
                                  {watch?.key === key ? fmtTime(Math.round((now - watch.at) / 1000)) : "Time"}
                                </button>
                              )}
                              <button onClick={() => save(o, n)} aria-label={`Log set ${n}`} className="grid h-11 w-11 flex-none place-items-center rounded-btn border-2 border-ink">
                                <Check />
                              </button>
                            </>
                          ) : (
                            <>
                              <button onClick={() => setEditing((s) => new Set(s).add(key))} className="flex min-h-11 flex-1 items-center gap-2 rounded-btn bg-soft px-3 text-left text-sm font-extrabold">
                                {show(ex.measure, done!)}
                                {done!.isPr && <span className="rounded-full bg-volt px-2 py-0.5 text-[10px] font-black text-onvolt">PR</span>}
                                {done!.state === "saving" && <span className="text-[10px] font-bold text-muted">saving</span>}
                                {done!.state === "error" && <span className="text-[10px] font-bold text-red-600">not saved, tap</span>}
                              </button>
                              <button onClick={() => unlog(o, n)} aria-label={`Undo set ${n}`} className="grid h-11 w-11 flex-none place-items-center rounded-btn bg-inv text-oninv">
                                <Check />
                              </button>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  )}
                  {!(taps && it.sets === 1) && <button
                    onClick={() => persistItems(items.map((x, i) => (i === o ? { ...x, sets: x.sets + 1 } : x)))}
                    className="w-full border-t border-line py-2.5 text-xs font-black uppercase tracking-wide text-muted"
                  >
                    + Set
                  </button>}
                </article>
              );
            })}
          </section>
        ))}

        <button onClick={() => setPicker({})} className="rounded-card border-2 border-dashed border-line py-4 text-sm font-black ">
          + Add exercise
        </button>
      </div>

      {/* Rest timer */}
      {rest && restLeft >= -20 && (
        <div className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 px-3 pb-3">
          <div className={`mx-auto flex max-w-[600px] items-center gap-3 rounded-card p-3 shadow-xl ${restLeft <= 0 ? "bg-volt text-onvolt" : "bg-pine text-white"}`}>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] opacity-70">{restLeft <= 0 ? "Rest's up" : "Rest"}</p>
              <p className="display text-[34px] tabular-nums">{restLeft <= 0 ? "Go" : fmtTime(restLeft)}</p>
              {restLeft > 0 && (
                <div className="mt-1 h-[4px] overflow-hidden rounded bg-white/15">
                  <div className="h-full bg-volt" style={{ width: `${(1 - restLeft / rest.total) * 100}%` }} />
                </div>
              )}
            </div>
            {restLeft > 0 && (
              <>
                <button onClick={() => setRest({ ...rest, endsAt: rest.endsAt - 15000 })} className="h-11 rounded-btn border border-white/25 px-3 text-xs font-black">-15</button>
                <button onClick={() => setRest({ endsAt: rest.endsAt + 15000, total: rest.total + 15 })} className="h-11 rounded-btn border border-white/25 px-3 text-xs font-black">+15</button>
              </>
            )}
            <button onClick={() => setRest(null)} className="h-11 rounded-btn px-3 text-xs font-black ">{restLeft <= 0 ? "Close" : "Skip"}</button>
          </div>
        </div>
      )}

      {picker && (
        <Picker
          library={library}
          swapFrom={picker.swap !== undefined ? items[picker.swap] : undefined}
          onClose={() => setPicker(null)}
          onPick={(key) => {
            const ex = exercise(key);
            if (picker.swap !== undefined) {
              persistItems(items.map((x, i) => (i === picker.swap ? { ...x, key, name: undefined, dose: undefined, move: undefined, rpe: undefined, ...(["load", "body"].includes(ex.measure) ? { reps: x.reps ?? 10 } : {}), weight: undefined, why: `Swapped in for ${itemName(x)}`, note: undefined, rest: ex.rest || x.rest } : x)));
            } else {
              const distance = ex.measure === "distance" || ex.measure === "carry";
              persistItems([...items, { key, block: session.kind === "own" ? "Workout" : "Added", sets: 3, reps: ex.measure === "load" || ex.measure === "body" ? 10 : undefined, meters: distance ? 500 : undefined, rest: ex.rest || 60 }]);
            }
            setPicker(null);
          }}
        />
      )}

      {finishing && (
        <FinishSheet
          busy={pending}
          sets={doneCount}
          onCancel={() => setFinishing(false)}
          onDiscard={() => start(() => discardSession(session.id))}
          athletic={athletic}
          before={session}
          failed={finishError}
          onFinish={(feel, notes, extras) =>
            start(async () => {
              setFinishError(false);
              try {
                await finishSession(session.id, feel, notes, extras);
                router.refresh();
              } catch {
                setFinishError(true);
              }
            })
          }
        />
      )}
    </main>
  );
}

function fromLogged(l: Logged): Vals {
  return { weight: l.weight != null ? String(l.weight) : "", reps: l.reps != null ? String(l.reps) : "", meters: l.meters != null ? String(l.meters) : "", time: l.seconds != null ? fmtTime(l.seconds) : "" };
}

function show(measure: string, l: Logged) {
  switch (measure) {
    case "load":
      return <span>{l.weight ?? 0} lb <span className="text-muted">x</span> {l.reps ?? 0}</span>;
    case "body":
      return <span>{l.reps ?? 0} reps{l.weight ? ` +${l.weight} lb` : ""}</span>;
    case "distance":
      return <span>{l.meters ? `${l.meters} m` : ""} {l.seconds ? fmtTime(l.seconds) : ""}{l.meters && l.seconds && l.meters >= 200 ? <span className="text-muted"> · {fmtPace((l.seconds / l.meters) * 1000)}</span> : null}</span>;
    case "carry":
      return <span>{l.weight ? `${l.weight} lb · ` : ""}{l.meters ?? 0} m{l.seconds ? ` · ${fmtTime(l.seconds)}` : ""}</span>;
    case "check":
      return <span>Done</span>;
    default:
      return <span>{fmtTime(l.seconds ?? 0)}</span>;
  }
}

const box = "h-11 min-w-0 flex-1 rounded-btn border border-line bg-canvas px-2 text-center text-[17px] font-extrabold tabular-nums";
function Field({ label, value, onChange, mode = "decimal", placeholder }: { label: string; value: string; onChange: (v: string) => void; mode?: "decimal" | "numeric" | "text"; placeholder?: string }) {
  return (
    <label className="relative flex min-w-0 flex-1">
      <input aria-label={label} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()} inputMode={mode} className={box} />
      <span className="pointer-events-none absolute bottom-0.5 right-1.5 text-[9px] font-bold text-muted">{label}</span>
    </label>
  );
}

function Inputs({ measure, v, set, perSide }: { measure: string; v: Vals; set: (f: keyof Vals, val: string) => void; perSide?: boolean }) {
  switch (measure) {
    case "load":
      return (<><Field label="lb" value={v.weight} onChange={(x) => set("weight", x)} /><Field label={perSide ? "reps/side" : "reps"} value={v.reps} onChange={(x) => set("reps", x)} mode="numeric" /></>);
    case "body":
      return (<><Field label={perSide ? "reps/side" : "reps"} value={v.reps} onChange={(x) => set("reps", x)} mode="numeric" /><Field label="+lb" value={v.weight} onChange={(x) => set("weight", x)} placeholder="0" /></>);
    case "distance":
      return (<><Field label="m" value={v.meters} onChange={(x) => set("meters", x)} mode="numeric" /><Field label="time" value={v.time} onChange={(x) => set("time", x)} mode="text" placeholder="m:ss" /></>);
    case "carry":
      return (<><Field label="lb" value={v.weight} onChange={(x) => set("weight", x)} /><Field label="m" value={v.meters} onChange={(x) => set("meters", x)} mode="numeric" /></>);
    default:
      return <Field label="time" value={v.time} onChange={(x) => set("time", x)} mode="text" placeholder="m:ss" />;
  }
}

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden>
      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Picker({ library, swapFrom, onPick, onClose }: { library: Lib; swapFrom?: SessionItem; onPick: (key: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const fromCat = swapFrom ? exercise(swapFrom.key).category : null;
  const list = library.filter((e) => e.name.toLowerCase().includes(q.toLowerCase()) && e.key !== swapFrom?.key);
  const cats = [...new Set(list.map((e) => e.category))].sort((a, b) => (a === fromCat ? -1 : b === fromCat ? 1 : 0));
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-canvas">
      <div className="flex items-center gap-2 border-b border-line px-4 pb-3 pt-[max(14px,env(safe-area-inset-top))]">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={swapFrom ? `Swap ${itemName(swapFrom)} for…` : "Search exercises"} className="h-11 min-w-0 flex-1 rounded-btn border border-line bg-card px-3 text-base font-semibold" />
        <button onClick={onClose} className="h-11 px-3 text-xs font-black text-muted">Close</button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-10">
        {q.trim().length > 1 && (
          <button onClick={() => onPick(`custom:${q.trim()}`)} className="mt-3 w-full rounded-card border-2 border-dashed border-line px-4 py-3 text-left text-sm font-extrabold">
            + Add &ldquo;{q.trim()}&rdquo; as a new exercise
          </button>
        )}
        {cats.map((c) => (
          <div key={c} className="mt-4">
            <p className="eyebrow">{CATEGORY_LABEL[c]}</p>
            <ul className="mt-1">
              {list.filter((e) => e.category === c).map((e) => (
                <li key={e.key}>
                  <button onClick={() => onPick(e.key)} className="w-full border-b border-line py-3 text-left text-[15px] font-bold">{e.name}</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FinishSheet({ busy, sets, athletic, before, failed = false, onFinish, onCancel, onDiscard }: { busy: boolean; sets: number; athletic?: Athletic; before?: Pick<GymSession, "feel" | "notes">; failed?: boolean; onFinish: (feel: number | null, notes: string, extras?: FinishExtras) => void; onCancel: () => void; onDiscard: () => void }) {
  const [feel, setFeel] = useState<number | null>(before?.feel ?? null);
  const [notes, setNotes] = useState(before?.notes ?? "");
  const [sure, setSure] = useState(false);
  const [effort, setEffort] = useState<number | null>(athletic?.effort ?? null);
  const [body, setBody] = useState<string | null>(athletic?.body ?? null);
  const [marks, setMarks] = useState<Record<string, string>>(athletic?.marks ?? {});
  return (
    <div className="fixed inset-0 z-[60] flex items-end bg-black/40" onClick={onCancel}>
      <div className="mx-auto w-full max-h-[92dvh] max-w-[620px] overflow-y-auto rounded-t-[16px] bg-card p-5 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <p className="display text-[28px]">Finish up</p>
        <p className="mt-1 text-sm font-semibold text-muted">{sets} sets logged. How did it feel?</p>
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {FEEL.map((f, i) => (
            <button key={f} onClick={() => setFeel(i + 1)} className={`rounded-btn py-3 text-[11px] font-black ${feel === i + 1 ? "bg-inv text-oninv" : "border border-line"}`}>{f}</button>
          ))}
        </div>
        {athletic && (
          <>
            <p className="mt-4 text-sm font-semibold text-muted">How hard was it, 1 to 10?</p>
            <div className="mt-2 grid grid-cols-10 gap-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} aria-pressed={effort === n} onClick={() => setEffort(n)} className={`h-11 rounded-[8px] text-sm font-black ${effort === n ? "bg-inv text-oninv" : "border border-line"}`}>{n}</button>
              ))}
            </div>
            <p className="mt-4 text-sm font-semibold text-muted">How does your body feel?</p>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {Object.entries(BODY_LABEL).map(([key, label]) => (
                <button key={key} aria-pressed={body === key} onClick={() => setBody(key)} className={`min-h-11 rounded-btn px-1 py-2 text-[11px] font-black leading-tight ${body === key ? "bg-inv text-oninv" : "border border-line"}`}>{label}</button>
              ))}
            </div>
            {athletic.metrics.length > 0 && (
              <>
                <p className="mt-4 text-sm font-semibold text-muted">Test results. Your best try for each.</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {athletic.metrics.map((m) => (
                    <label key={m.key} className="rounded-btn border border-line p-2.5 text-xs font-bold text-muted">{m.label}
                      <input inputMode={m.unit === "in" ? "text" : "decimal"} value={marks[m.key] ?? ""} onChange={(e) => setMarks({ ...marks, [m.key]: e.target.value })} placeholder={m.unit === "in" ? `inches or 6'4"` : m.unit === "s" ? "seconds" : "count"} className="mt-1 h-11 w-full rounded-btn border border-line bg-canvas px-2.5 text-base font-bold text-ink" />
                      <span className="mt-1 block text-[11px] font-medium">{athletic.bests[m.key] != null ? `Best ${fmt(m, athletic.bests[m.key]!)}` : m.how}</span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </>
        )}
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes for next time (optional)" rows={2} className="mt-3 w-full rounded-btn border border-line bg-canvas p-3 text-sm font-semibold" />
        {failed && <p role="alert" className="mt-3 text-sm font-bold text-red-600">That didn&apos;t save. Your sets are safe. Try again.</p>}
        <button disabled={busy} onClick={() => onFinish(feel, notes, athletic && { effort, body, marks })} className="mt-3 w-full rounded-btn bg-volt py-4 text-base font-black text-onvolt disabled:opacity-60">
          {busy ? "Saving…" : "Finish session"}
        </button>
        <div className="mt-2 flex justify-between">
          <button onClick={onCancel} className="py-2 text-xs font-bold text-muted">Keep going</button>
          <button onClick={() => (sure ? onDiscard() : setSure(true))} className={`py-2 text-xs font-bold ${sure ? "text-red-600" : "text-muted"}`}>{sure ? "Tap again to delete it" : "Discard session"}</button>
        </div>
      </div>
    </div>
  );
}
