"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ChevronRight } from "lucide-react";
import { restoreJob } from "@/app/actions";
import { blankJob, JobSheet, toDraft, type Draft, type Kid } from "@/components/job-sheet";
import { Avatar } from "@/components/ui";
import { PARTS, whenLabel } from "@/lib/jobs";
import type { Responsibility } from "@/lib/types";

export function JobsEditor({ kids, jobs, removedCount, pillars }: { kids: Kid[]; jobs: Responsibility[]; removedCount: number; pillars: boolean }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: string } | null>(null);
  const [undoing, startUndo] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const add = (personId = kids[0]?.id ?? "") => setDraft(blankJob(personId, "morning"));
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
                      <p className="text-[14px] text-muted">{whenLabel(j)}{j.fitness ? " · Training page" : ""}{j.points !== 1 ? ` · ${j.points} pts` : ""}</p>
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
