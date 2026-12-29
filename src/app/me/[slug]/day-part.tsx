"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { blankJob, JobSheet, type Draft } from "@/components/job-sheet";
import { Card } from "@/components/ui";
import { cleanDays, daysLabel, dueOn, partWord } from "@/lib/jobs";
import { todayISO } from "@/lib/dates";
import type { Part } from "@/lib/types";

type Group = Part | "week";
type Kid = { id: string; name: string };

/**
 * One part of the day. Closed, it names its jobs; a tap on the heading opens or closes it.
 * Parents on their own phone also get a + that adds a job to this part.
 */
export function DayPart({ part, label, titles, done, isNow, startOpen, addFor, pillars, children }: {
  part: Group; label: string; titles: string[]; done: number; isNow: boolean; startOpen: boolean; addFor: Kid | null; pillars: boolean; children: ReactNode;
}) {
  // Until someone taps, the page decides: the current part is open, a finished morning folds away.
  const [tapped, setTapped] = useState<boolean | null>(null);
  const open = tapped ?? startOpen;
  const id = useId();
  const total = titles.length;
  return (
    <Card className="px-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setTapped(!open)}
          className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="eyebrow">{label}</span>
              {isNow && <span className="rounded-[6px] bg-volt px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-onvolt">Now</span>}
            </span>
            {!open && <span className="mt-1 line-clamp-2 text-[15px] leading-snug text-muted">{titles.join(", ")}</span>}
          </span>
          <span className="flex-none text-[14px] font-bold text-muted">
            {done === total ? "All done" : done > 0 ? `${done} of ${total}` : `${total} ${total === 1 ? "job" : "jobs"}`}
          </span>
          <ChevronDown size={20} aria-hidden className={`flex-none text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {addFor && <AddJob addFor={addFor} group={part} label={label} pillars={pillars} onAdded={() => setTapped(true)} />}
      </div>
      <ul id={id} hidden={!open} className="border-t border-line pb-1">
        {children}
      </ul>
    </Card>
  );
}

/** For a kid with nothing on the list yet. */
export function AddFirstJob({ addFor, pillars }: { addFor: Kid; pillars: boolean }) {
  return <AddJob addFor={addFor} group="morning" pillars={pillars} />;
}

function AddJob({ addFor, group, label, pillars, onAdded }: { addFor: Kid; group: Group; label?: string; pillars: boolean; onAdded?: () => void }) {
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const part: Part = group === "week" ? "weekly" : group;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const saved = (job: Draft) => {
    setAdding(false);
    setToast(addedNote(job));
    if (job.part === part) onAdded?.();
  };

  return (
    <>
      {label ? (
        <button type="button" onClick={() => setAdding(true)} aria-label={`Add a job: ${label}`} className="-mr-1.5 grid h-11 w-11 flex-none place-items-center rounded-full bg-soft">
          <Plus size={20} strokeWidth={2.6} aria-hidden />
        </button>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="min-h-[52px] w-full rounded-card border border-line bg-card text-[16px] font-bold">Add a first job</button>
      )}
      {adding && (
        <JobSheet start={blankJob(addFor.id, part, group === "week")} onlyFor={addFor.name} pillars={pillars} onClose={() => setAdding(false)} onSaved={(_, job) => saved(job)} />
      )}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-40 px-4">
        {toast && <p className="mx-auto max-w-[460px] rounded-[14px] bg-pine px-4 py-4 text-[15px] font-bold text-white shadow-lg">{toast}</p>}
      </div>
    </>
  );
}

/** Say where the job went, and when it first shows if that isn't today. */
function addedNote(job: Draft): string {
  const where = job.onceAWeek ? "This week" : partWord(job.part);
  const days = job.onceAWeek ? null : cleanDays(job.part, job.days);
  if (dueOn({ part: job.part, days, since: null }, todayISO())) return `Added to ${where}`;
  return `Added. It shows up on ${daysLabel(days).replace(/^(School|Weekends)/, (w) => w.toLowerCase())}.`;
}
