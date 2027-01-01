"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { removeJob, saveJob } from "@/app/actions";
import { Avatar } from "@/components/ui";
import { cleanPoints, DAY_NAMES, EVERY_DAY, PARTS, partWord, sameDays, SCHOOL_DAYS, WEEKENDS } from "@/lib/jobs";
import { PILLAR_LABEL, PILLARS, type Part, type Pillar, type Responsibility } from "@/lib/types";

export type Kid = { id: string; name: string; initials: string; color: string };
export type Draft = { id: string | null; title: string; personId: string; part: Part; days: number[]; onceAWeek: boolean; pillar: Pillar; house: boolean; fitness: boolean; points: number };

export const toDraft = (j: Responsibility): Draft => ({
  id: j.id, title: j.title, personId: j.personId, part: j.part, days: j.days ?? (j.part === "weekly" ? [] : EVERY_DAY), onceAWeek: j.part === "weekly" && !j.days, pillar: j.pillar, house: j.house, fitness: j.fitness, points: j.points,
});

/** A new job for someone, starting on a time of day. Every day unless it's a once-a-week one. */
export const blankJob = (personId: string, part: Part, onceAWeek = false): Draft => ({
  id: null, title: "", personId, part, days: onceAWeek ? [] : EVERY_DAY, onceAWeek, pillar: "character", house: false, fitness: false, points: 1,
});

const chip = (on: boolean) => `min-h-11 rounded-full border px-3 text-[14px] font-bold ${on ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`;

/** The one panel for adding and editing. Nothing changes until Save. */
export function JobSheet({ start, kids = [], onlyFor, pillars, onClose, onSaved, onRemoved }: {
  start: Draft; kids?: Kid[]; pillars: boolean; onClose: () => void; onSaved: (text: string, job: Draft) => void; onRemoved?: (id: string, title: string) => void;
  /** Opened from one kid's page: it's for them, so skip Who and the settings that live on Daily jobs. */
  onlyFor?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [d, setD] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useTransition();
  const set = (patch: Partial<Draft>) => { setError(null); setD((x) => ({ ...x, ...patch })); };

  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    // Hold the page still behind the panel.
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = was; el?.close(); };
  }, []);

  const save = () => {
    if (!d.title.trim()) return setError("Give the job a name.");
    if (!d.onceAWeek && !d.days.length) return setError("Pick at least one day.");
    if (cleanPoints(d.points) === null) return setError("Points need to be a whole number from 0 to 100.");
    run(async () => {
      const r = await saveJob(d.id, { title: d.title, personId: d.personId, part: d.part, days: d.onceAWeek ? null : d.days, pillar: pillars ? d.pillar : undefined, house: d.house, fitness: d.fitness, points: d.points })
        .catch(() => ({ ok: false as const, reason: "That didn't save. Check your connection and try again." }));
      if (r.ok) onSaved(d.id ? "Saved" : "Added", d);
      else setError(r.reason);
    });
  };
  const remove = () =>
    run(async () => {
      const r = await removeJob(d.id!).catch(() => ({ ok: false as const, reason: "That didn't work. Check your connection and try again." }));
      if (r.ok) onRemoved?.(d.id!, start.title);
      else setError(r.reason);
    });

  const setPart = (part: Part) => set({ part, ...(part !== "weekly" && d.onceAWeek ? { onceAWeek: false, days: EVERY_DAY } : {}) });
  const presets: [string, number[]][] = [["Every day", EVERY_DAY], ["School days", SCHOOL_DAYS], ["Weekends", WEEKENDS]];

  return (
    <dialog
      ref={ref}
      aria-labelledby="job-sheet-title"
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
      className="mx-auto mb-0 mt-auto max-h-[94dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-card p-0 text-ink backdrop:bg-[#0d1917]/60 md:my-auto md:rounded-[26px]"
    >
      <form
        onSubmit={(e) => { e.preventDefault(); save(); }}
        className="px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4"
      >
        <div className="flex items-center justify-between">
          <h2 id="job-sheet-title" className="display text-[25px]">{d.id ? "Edit job" : onlyFor ? `Add a job for ${onlyFor}` : "Add a job"}</h2>
          <button type="button" onClick={onClose} disabled={busy} className="-mr-2 min-h-11 px-2 text-[15px] font-bold text-muted">Close</button>
        </div>

        <label className="mt-2 block text-[14px] font-bold" htmlFor="job-title">Job</label>
        <input
          id="job-title"
          value={d.title}
          maxLength={80}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="Like Feed the dog"
          autoComplete="off"
          enterKeyHint="done"
          className="mt-2 w-full rounded-btn border border-ring bg-canvas px-3.5 py-3 text-[17px] font-semibold"
        />

        <label className="mt-4 block text-[14px] font-bold" htmlFor="job-points">Points</label>
        <input
          id="job-points"
          value={Number.isFinite(d.points) ? String(d.points) : ""}
          inputMode="numeric"
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, "");
            set({ points: raw === "" ? Number.NaN : Number(raw) });
          }}
          placeholder="1"
          autoComplete="off"
          className="mt-2 w-full rounded-btn border border-ring bg-canvas px-3.5 py-3 text-[17px] font-semibold"
        />
        <p className="mt-1.5 text-[14px] text-muted">Most jobs are 1. A bigger job can be worth more.</p>

        {!onlyFor && <fieldset className="mt-4">
          <legend className="text-[14px] font-bold">Who</legend>
          <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(72px,1fr))] gap-2">
            {kids.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={d.personId === k.id}
                onClick={() => set({ personId: k.id })}
                className={`flex min-w-0 flex-col items-center gap-1 rounded-[14px] border-2 py-2 text-[14px] font-bold ${d.personId === k.id ? "border-ink" : "border-line"}`}
              >
                <Avatar initials={k.initials} size={34} color={k.color} />
                <span className="max-w-full truncate px-1">{k.name}</span>
              </button>
            ))}
          </div>
        </fieldset>}

        <fieldset className="mt-4">
          <legend className="text-[14px] font-bold">When</legend>
          <div className="mt-2 flex gap-1.5">
            {PARTS.map((p) => (
              <button key={p} type="button" aria-pressed={d.part === p} onClick={() => setPart(p)} className={`${chip(d.part === p)} flex-auto whitespace-nowrap !px-1.5 !text-[13.5px]`}>{partWord(p)}</button>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="text-[14px] font-bold">Days</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {presets.map(([label, days]) => {
              const on = !d.onceAWeek && sameDays(d.days, days);
              return <button key={label} type="button" aria-pressed={on} onClick={() => set({ days, onceAWeek: false })} className={chip(on)}>{label}</button>;
            })}
            {d.part === "weekly" && (
              <button type="button" aria-pressed={d.onceAWeek} onClick={() => set({ onceAWeek: true, days: [] })} className={chip(d.onceAWeek)}>Once a week</button>
            )}
          </div>
          <div className="mt-2.5 flex justify-between">
            {DAY_NAMES.map((name, i) => {
              const on = d.days.includes(i);
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={on}
                  onClick={() => set({ onceAWeek: false, days: on ? d.days.filter((x) => x !== i) : [...d.days, i].sort((a, b) => a - b) })}
                  className={`grid h-11 w-11 place-items-center rounded-full text-[15px] font-extrabold ${on ? "bg-inv text-oninv" : "bg-soft text-muted"}`}
                >
                  {name[0]}
                </button>
              );
            })}
          </div>
          {d.onceAWeek && <p className="mt-2 text-[14px] text-muted">They can do it any day this week.</p>}
        </fieldset>

        {!onlyFor && (
          <>
        <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-[14px] border border-line px-3.5 py-2.5">
          <span>
            <span className="block text-[15px] font-bold">House job</span>
            <span className="block text-[14px] text-muted">Comes up on Draft day and can go to anyone.</span>
          </span>
          <input type="checkbox" checked={d.house} onChange={(e) => set({ house: e.target.checked })} className="h-6 w-6 flex-none accent-[var(--wos-inv)]" />
        </label>

        <label className="mt-2.5 flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-[14px] border border-line px-3.5 py-2.5">
          <span>
            <span className="block text-[15px] font-bold">Fitness job</span>
            <span className="block text-[14px] text-muted">Shows on their training page. Still counts toward finishing the day.</span>
          </span>
          <input type="checkbox" checked={d.fitness} onChange={(e) => set({ fitness: e.target.checked })} className="h-6 w-6 flex-none accent-[var(--wos-inv)]" />
        </label>
          </>
        )}

        {pillars && (
          <label className="mt-4 flex items-center justify-between gap-3 text-[14px] font-bold">
            Pillar
            <select value={d.pillar} onChange={(e) => set({ pillar: e.target.value as Pillar })} className="min-h-11 rounded-btn border border-ring bg-canvas px-3 text-[16px] font-semibold">
              {PILLARS.map((p) => <option key={p} value={p}>{PILLAR_LABEL[p]}</option>)}
            </select>
          </label>
        )}

        <p role="alert" className={error ? "mt-3 text-[14px] font-bold text-[#c2410c]" : "sr-only"}>{error}</p>
        <button disabled={busy} className="mt-5 min-h-[52px] w-full rounded-btn bg-volt text-[16px] font-extrabold text-onvolt disabled:opacity-60">{busy ? "Saving" : d.id ? "Save" : "Add job"}</button>
        {d.id && (
          <button type="button" disabled={busy} onClick={remove} className="mt-1.5 min-h-11 w-full text-[15px] font-bold text-muted">Remove this job</button>
        )}
      </form>
    </dialog>
  );
}
