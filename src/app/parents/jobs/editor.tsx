"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronRight } from "lucide-react";
import { removeJob, restoreJob, saveJob } from "@/app/actions";
import { Avatar } from "@/components/ui";
import { DAY_NAMES, EVERY_DAY, PARTS, partWord, sameDays, SCHOOL_DAYS, WEEKENDS, whenLabel } from "@/lib/jobs";
import { PILLAR_LABEL, PILLARS, type Part, type Pillar, type Responsibility } from "@/lib/types";

type Kid = { id: string; name: string; initials: string; color: string };
type Draft = { id: string | null; title: string; personId: string; part: Part; days: number[]; onceAWeek: boolean; pillar: Pillar; house: boolean; fitness: boolean };

const toDraft = (j: Responsibility): Draft => ({
  id: j.id, title: j.title, personId: j.personId, part: j.part, days: j.days ?? (j.part === "weekly" ? [] : EVERY_DAY), onceAWeek: j.part === "weekly" && !j.days, pillar: j.pillar, house: j.house, fitness: j.fitness,
});

export function JobsEditor({ kids, jobs, removedCount, pillars }: { kids: Kid[]; jobs: Responsibility[]; removedCount: number; pillars: boolean }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: string } | null>(null);
  const [undoing, startUndo] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const add = (personId = kids[0]?.id ?? "") => setDraft({ id: null, title: "", personId, part: "morning", days: EVERY_DAY, onceAWeek: false, pillar: "character", house: false, fitness: false });
  const sorted = [...jobs].sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || a.sortOrder - b.sortOrder);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1000px] flex-col gap-4 px-5 pb-24 pt-[max(22px,env(safe-area-inset-top))]">
      <header>
        <Link href="/parents" className="-ml-2 inline-block px-2 py-2 text-[14px] font-bold text-muted">← Parents</Link>
        <div className="mt-1 flex items-center justify-between gap-3">
          <h1 className="display text-[34px]">Daily jobs</h1>
          <button onClick={() => add()} className="min-h-11 rounded-btn bg-volt px-4 text-[15px] font-extrabold text-onvolt">+ Add</button>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        {kids.map((k) => {
          const mine = sorted.filter((j) => j.personId === k.id);
          return (
            <section key={k.id} aria-label={`${k.name}'s jobs`} className="min-w-0 rounded-card border border-line bg-card px-4 pb-1 pt-4">
              <div className="mb-2 flex items-center gap-3">
                <Avatar initials={k.initials} size={36} color={k.color} />
                <h2 className="display min-w-0 flex-1 truncate text-[22px]">{k.name}</h2>
                <span className="text-[14px] text-muted">{mine.length} {mine.length === 1 ? "job" : "jobs"}</span>
              </div>
              {mine.length === 0 && (
                <button onClick={() => add(k.id)} className="mb-3 min-h-11 w-full rounded-btn border border-line text-[15px] font-bold">Add a first job</button>
              )}
              <ul>
                {mine.map((j) => (
                  <li key={j.id} className="flex items-center gap-3 border-t border-line py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[16px] font-bold">{j.title}</p>
                      <p className="text-[14px] text-muted">{whenLabel(j)}{j.fitness ? " · Training page" : ""}</p>
                    </div>
                    <button onClick={() => setDraft(toDraft(j))} aria-label={`Edit ${j.title}`} className="min-h-11 flex-none rounded-full border border-ring px-4 text-[14px] font-bold">Edit</button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <Link href="/parents/jobs/removed" className="flex min-h-14 items-center justify-between rounded-card border border-line bg-card px-4 text-[16px] font-bold">
        Removed jobs
        <span className="flex items-center gap-1 text-muted">{removedCount} <ChevronRight size={18} aria-hidden /></span>
      </Link>

      {draft && (
        <JobSheet
          key={draft.id ?? "new"}
          start={draft}
          kids={kids}
          pillars={pillars}
          onClose={() => setDraft(null)}
          onSaved={(text) => { setDraft(null); setToast({ text }); }}
          onRemoved={(id, title) => { setDraft(null); setToast({ text: `Removed "${title}"`, undo: id }); }}
        />
      )}

      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-40 px-4">
        {toast && (
          <div className="pointer-events-auto mx-auto flex min-h-14 max-w-[460px] items-center justify-between gap-3 rounded-[14px] bg-pine pl-4 pr-2 text-[15px] font-bold text-white shadow-lg">
            <span className="min-w-0 truncate">{toast.text}</span>
            {toast.undo && (
              <button
                disabled={undoing}
                onClick={() => {
                  const id = toast.undo!;
                  startUndo(async () => {
                    const r = await restoreJob(id).catch(() => ({ ok: false as const }));
                    setToast({ text: r.ok ? "It's back" : "That didn't work. Try Removed jobs." });
                  });
                }}
                className="min-h-11 flex-none px-3 text-volt disabled:opacity-60"
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

const chip = (on: boolean) => `min-h-11 rounded-full border px-3 text-[14px] font-bold ${on ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`;

/** The one panel for adding and editing. Nothing changes until Save. */
function JobSheet({ start, kids, pillars, onClose, onSaved, onRemoved }: {
  start: Draft; kids: Kid[]; pillars: boolean; onClose: () => void; onSaved: (text: string) => void; onRemoved: (id: string, title: string) => void;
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
    run(async () => {
      const r = await saveJob(d.id, { title: d.title, personId: d.personId, part: d.part, days: d.onceAWeek ? null : d.days, pillar: pillars ? d.pillar : undefined, house: d.house, fitness: d.fitness })
        .catch(() => ({ ok: false as const, reason: "That didn't save. Check your connection and try again." }));
      if (r.ok) onSaved(d.id ? "Saved" : "Added");
      else setError(r.reason);
    });
  };
  const remove = () =>
    run(async () => {
      const r = await removeJob(d.id!).catch(() => ({ ok: false as const, reason: "That didn't work. Check your connection and try again." }));
      if (r.ok) onRemoved(d.id!, start.title);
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
          <h2 id="job-sheet-title" className="display text-[25px]">{d.id ? "Edit job" : "Add a job"}</h2>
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

        <fieldset className="mt-4">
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
        </fieldset>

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
