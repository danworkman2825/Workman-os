"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { logTraining, undoTraining } from "@/app/train/actions";
import { KIND_LABEL } from "@/components/training/bits";
import { BODY_LABEL, fmt, KID_EFFORT, shortDate } from "@/lib/training/engine";
import type { Metric, Session } from "@/lib/training/types";

type Done = { onDate: string; effort: number | null; body: string | null; minutes: number | null; note: string | null; marks: Record<string, number> } | null;

function useTimer() {
  const [end, setEnd] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!end) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [end]);
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
  useEffect(() => {
    if (end && left === 0) {
      navigator.vibrate?.([200, 100, 200]);
      const t = setTimeout(() => setEnd(null), 1500);
      return () => clearTimeout(t);
    }
  }, [end, left]);
  return {
    left,
    total,
    running: end !== null,
    start: (s: number) => { setTotal(s); setNow(Date.now()); setEnd(Date.now() + s * 1000); },
    stop: () => setEnd(null),
  };
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function Player(props: {
  personId: string;
  slug: string;
  name: string;
  session: Session;
  weekLabel: string;
  scale: "kid" | "rpe";
  metrics: Metric[];
  bests: Record<string, number | null>;
  done: Done;
}) {
  const { session, done } = props;
  const router = useRouter();
  const storeKey = `wos-train-${props.personId}-${session.key}`;
  const allItems = session.blocks.flatMap((b, bi) => b.items.map((_, ii) => `${bi}.${ii}`));
  const [checked, setChecked] = useState<Set<string>>(() => new Set(done ? allItems : []));
  const hydrated = useRef(false);
  useEffect(() => {
    if (hydrated.current || done) return;
    hydrated.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? "[]") as string[];
      // Restore ticks from this device after hydration; the server can't know them.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved.length) setChecked(new Set(saved));
    } catch {}
  }, [storeKey, done]);
  useEffect(() => {
    if (!done) localStorage.setItem(storeKey, JSON.stringify([...checked]));
  }, [checked, storeKey, done]);

  const timer = useTimer();
  const [effort, setEffort] = useState<number | null>(done?.effort ?? null);
  const [body, setBody] = useState<string | null>(done?.body ?? null);
  const [minutes, setMinutes] = useState<string>(String(done?.minutes ?? session.minutes));
  const [note, setNote] = useState(done?.note ?? "");
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(props.metrics.map((m) => [m.key, done?.marks[m.key] !== undefined ? String(done.marks[m.key]) : ""])),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(!done);

  const toggle = (k: string) =>
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const count = checked.size;
  const pct = Math.round((count / allItems.length) * 100);
  const kid = props.scale === "kid";

  function save() {
    setError(null);
    if (effort === null) return setError(kid ? "Tap how hard it was." : "Pick an RPE.");
    start(async () => {
      const r = await logTraining({ personId: props.personId, sessionKey: session.key, effort, body, minutes: Number(minutes) || null, note, marks });
      if (!r.ok) return setError(r.error);
      localStorage.removeItem(storeKey);
      const q = new URLSearchParams({ done: session.key });
      if (r.prs.length) q.set("pr", r.prs.join("|"));
      router.push(`/train/${props.slug}?${q}`);
    });
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-3.5 px-5 pb-56 pt-[max(22px,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <Link href={`/train/${props.slug}`} className="eyebrow">← Training</Link>
        <span className="eyebrow">{props.weekLabel}</span>
      </header>
      <div>
        <p className="eyebrow">{session.day} · {session.minutes} min</p>
        <h1 className="display mt-1 text-[38px]">{session.title}</h1>
        <p className="mt-1 text-sm font-semibold text-muted">{session.focus}</p>
      </div>

      {done && (
        <section className="rounded-card bg-volt p-4 text-onvolt">
          <p className="text-sm font-black uppercase italic">Done {shortDate(done.onDate)}</p>
          <p className="text-xs font-bold">Tap any step to look back at it. You can edit how it went below.</p>
        </section>
      )}

      {session.swap && (
        <details className="rounded-card border border-line bg-card px-4 py-3">
          <summary className="cursor-pointer text-sm font-extrabold">No space or bad weather?</summary>
          <p className="mt-1.5 text-sm text-muted">{session.swap}</p>
        </details>
      )}

      {session.blocks.map((b, bi) => (
        <section key={bi} className="rounded-card border border-line bg-card px-4 py-1">
          <div className="pt-3">
            <span className="eyebrow">{b.title}</span>
            {b.note && <p className="mt-1 text-xs font-medium text-muted">{b.note}</p>}
          </div>
          <ul>
            {b.items.map((it, ii) => {
              const k = `${bi}.${ii}`;
              const on = checked.has(k);
              return (
                <li key={k} className="border-t border-line first:border-0">
                  <div className="flex items-start gap-3 py-3">
                    <button
                      onClick={() => toggle(k)}
                      aria-pressed={on}
                      aria-label={`${it.name} done`}
                      className={`mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full border-2 ${on ? "border-ink bg-ink text-oninv" : "border-ring"}`}
                    >
                      {on && (
                        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                          <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </button>
                    <div className="min-w-0 flex-1" onClick={() => toggle(k)}>
                      <p className={`text-[15px] leading-snug ${on ? "font-semibold text-muted" : "font-extrabold"}`}>{it.name}</p>
                      <p className="mt-0.5 text-sm font-bold">{it.dose}</p>
                      {it.cue && !on && <p className="mt-0.5 text-[13px] text-muted">{it.cue}</p>}
                      {it.parent && !on && (
                        <p className="mt-1.5 rounded-[8px] bg-soft px-2.5 py-1.5 text-[13px]">
                          <b className="text-[10px] font-extrabold uppercase tracking-[0.12em]">Parent&apos;s job </b>
                          {it.parent}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-none flex-col items-end gap-1.5">
                      <span className="rounded-[6px] border border-line px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{KIND_LABEL[it.kind]}</span>
                      {it.rest && !done && (
                        <button onClick={() => timer.start(it.rest!)} className="rounded-btn border border-ink px-2 py-1 text-[11px] font-black uppercase italic">
                          Rest {it.rest >= 60 ? mmss(it.rest) : `${it.rest}s`}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="rounded-card border border-line bg-card p-4">
        <span className="eyebrow">{done && !editing ? "How it went" : "Finish"}</span>
        {done && !editing ? (
          <div className="mt-2 text-sm">
            <p className="font-bold">
              {[
                props.scale === "rpe" ? (done.effort ? `RPE ${done.effort}` : null) : KID_EFFORT.find((e) => e.v === done.effort)?.label,
                done.body ? BODY_LABEL[done.body as keyof typeof BODY_LABEL] : null,
                done.minutes ? `${done.minutes} min` : null,
              ].filter(Boolean).join(" · ")}
            </p>
            {props.metrics.map((m) => done.marks[m.key] !== undefined && (
              <p key={m.key} className="mt-1 font-semibold">{m.label}: {fmt(m, done.marks[m.key])}</p>
            ))}
            {done.note && <p className="mt-1 text-muted">&ldquo;{done.note}&rdquo;</p>}
            <div className="mt-3 flex gap-2">
              <button onClick={() => setEditing(true)} className="rounded-btn border border-line px-3 py-2 text-xs font-bold uppercase">Edit</button>
              <button
                disabled={pending}
                onClick={() => start(async () => { await undoTraining(props.personId, session.key); router.push(`/train/${props.slug}`); })}
                className="rounded-btn border border-line px-3 py-2 text-xs font-bold uppercase text-muted"
              >
                Not done after all
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex flex-col gap-4">
            {props.metrics.length > 0 && (
              <div>
                <p className="text-sm font-extrabold">Test results</p>
                <p className="text-xs text-muted">Best try for each. Leave blank if you skipped it.</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {props.metrics.map((m) => (
                    <label key={m.key} className="flex flex-col gap-1 rounded-[10px] border border-line p-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{m.label}</span>
                      <input
                        inputMode="decimal"
                        value={marks[m.key]}
                        onChange={(e) => setMarks({ ...marks, [m.key]: e.target.value })}
                        placeholder={m.unit === "in" ? `inches or 6'4"` : m.unit === "s" ? "seconds" : "count"}
                        className="w-full rounded-btn border border-line bg-canvas px-2.5 py-2 text-base font-bold"
                      />
                      <span className="text-[11px] text-muted">{props.bests[m.key] != null ? `Best ${fmt(m, props.bests[m.key]!)}` : m.how}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="text-sm font-extrabold">{kid ? "How hard was it?" : "Session RPE"}</p>
              <div className={`mt-2 grid gap-1.5 ${kid ? "grid-cols-5" : "grid-cols-10"}`}>
                {(kid ? KID_EFFORT : Array.from({ length: 10 }, (_, i) => ({ v: i + 1, label: String(i + 1) }))).map((e) => (
                  <button
                    key={e.v}
                    onClick={() => setEffort(e.v)}
                    aria-pressed={effort === e.v}
                    className={`min-h-[44px] rounded-btn border px-1 text-[11px] font-black uppercase leading-tight ${effort === e.v ? "border-ink bg-inv text-oninv" : "border-line"}`}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
              {!kid && <p className="mt-1 text-[11px] text-muted">1 = nothing, 5 = solid work, 8 = two reps left, 10 = all out.</p>}
            </div>
            <div>
              <p className="text-sm font-extrabold">How does your body feel?</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {(Object.keys(BODY_LABEL) as (keyof typeof BODY_LABEL)[]).map((b) => (
                  <button
                    key={b}
                    onClick={() => setBody(body === b ? null : b)}
                    aria-pressed={body === b}
                    className={`min-h-[44px] rounded-btn border px-1 text-[11px] font-black uppercase leading-tight ${body === b ? "border-ink bg-inv text-oninv" : "border-line"}`}
                  >
                    {BODY_LABEL[b]}
                  </button>
                ))}
              </div>
              {body === "pain" && <p className="mt-1.5 text-xs font-bold">Mom and Dad will get a heads-up. Tell them where it hurts below.</p>}
            </div>
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted">Minutes</span>
                <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} className="rounded-btn border border-line bg-canvas px-2.5 py-2 text-base font-bold" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-muted">Note</span>
                <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={kid ? "Anything cool happen?" : "Times, weights, how it felt"} className="rounded-btn border border-line bg-canvas px-2.5 py-2 text-base" />
              </label>
            </div>
            {error && <p className="text-sm font-bold" role="alert">{error}</p>}
          </div>
        )}
      </section>

      {(!done || editing) && (
        <div className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-canvas/95 px-5 pb-3 pt-3 backdrop-blur">
          <div className="mx-auto flex max-w-[620px] flex-col gap-2.5">
            {timer.running ? (
              <button onClick={timer.stop} className="relative overflow-hidden rounded-btn bg-inv py-3 text-oninv" aria-live="polite">
                <i className="absolute inset-y-0 left-0 bg-white/15" style={{ width: `${(timer.left / Math.max(1, timer.total)) * 100}%` }} />
                <span className="relative text-base font-black uppercase italic">{timer.left === 0 ? "Go" : `Rest ${mmss(timer.left)}`}</span>
                <span className="relative ml-2 text-[11px] font-bold uppercase">tap to skip</span>
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <div className="h-[6px] flex-1 overflow-hidden rounded-[3px] bg-ring">
                  <div className="h-full bg-ink" style={{ width: `${pct}%` }} />
                </div>
                <span className="text-xs font-bold text-muted">{count} of {allItems.length}</span>
              </div>
            )}
            <button disabled={pending} onClick={save} className="rounded-btn bg-volt py-4 text-base font-black uppercase italic text-onvolt disabled:opacity-60">
              {pending ? "Saving…" : done ? "Save changes" : count === allItems.length ? "Log session" : "Finish and log"}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
