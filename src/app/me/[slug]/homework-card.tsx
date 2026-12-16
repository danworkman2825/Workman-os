"use client";

import { useState, useTransition } from "react";
import { addHomework, noHomeworkToday, removeHomework, setHomeworkDone } from "@/app/homework-actions";

type Item = { id: string; subject: string; detail: string | null; done: boolean; onDate: string };

/** The Homework job, opened up: what I have, check it off, or "No homework today". */
export function HomeworkCard({ personId, items, none, checkedBy, today }: { personId: string; items: Item[]; none: boolean; checkedBy: string | null; today: string }) {
  const [pending, start] = useTransition();
  const [subject, setSubject] = useState("");
  const [detail, setDetail] = useState("");
  const open = items.filter((i) => !i.done);
  const done = !none && items.some((i) => i.onDate === today) && open.length === 0;
  const run = (fn: () => Promise<unknown>) => start(async () => void (await fn()));

  return (
    <li className="border-t border-line py-3 first:border-0">
      <div className="flex items-center gap-3">
        <span className={`grid h-7 w-7 flex-none place-items-center rounded-full border-2 ${done || none ? "border-ink bg-ink text-oninv" : "border-ring"}`} aria-hidden>
          {(done || none) && (
            <svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          )}
        </span>
        <span className={`flex-1 text-[15px] ${done || none ? "font-medium text-muted" : "font-bold"}`}>
          Homework{none ? ": none today" : open.length ? `: ${open.length} left` : done ? ": all done" : ""}
        </span>
        {checkedBy && <span className="rounded-[6px] bg-volt px-2 py-0.5 text-[10px] font-extrabold uppercase text-onvolt">Checked</span>}
        <span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-[6px] border-[1.5px] border-ink text-[11px] font-black italic">M</span>
      </div>

      {!none && items.length > 0 && (
        <ul className="ml-10 mt-2 flex flex-col gap-1">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-2">
              <button
                disabled={pending}
                onClick={() => run(() => setHomeworkDone(i.id, !i.done))}
                aria-pressed={i.done}
                className="flex min-h-[40px] flex-1 items-center gap-2 text-left"
              >
                <span className={`h-5 w-5 flex-none rounded-[5px] border-2 ${i.done ? "border-ink bg-ink" : "border-ring"}`} aria-hidden />
                <span className={`text-[14px] ${i.done ? "text-muted line-through" : "font-bold"}`}>
                  {i.subject}
                  {i.detail && <span className="font-medium text-muted"> · {i.detail}</span>}
                  {i.onDate < today && !i.done && <span className="font-semibold text-muted"> · from earlier</span>}
                </span>
              </button>
              <button disabled={pending} onClick={() => run(() => removeHomework(i.id))} aria-label={`Remove ${i.subject}`} className="px-2 text-[12px] font-bold text-muted">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {!none && (
        <form
          className="ml-10 mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!subject.trim()) return;
            run(async () => {
              await addHomework(personId, subject, detail);
              setSubject("");
              setDetail("");
            });
          }}
        >
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={60} placeholder="Subject" aria-label="Subject" className="h-10 w-[120px] rounded-btn border border-line bg-canvas px-2.5 text-[14px] outline-none focus:border-ink" />
          <input value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={200} placeholder="What is it?" aria-label="What is it" className="h-10 min-w-0 flex-1 rounded-btn border border-line bg-canvas px-2.5 text-[14px] outline-none focus:border-ink" />
          <button disabled={pending || !subject.trim()} className="h-10 rounded-btn bg-inv px-3 text-[12px] font-extrabold uppercase text-oninv disabled:opacity-40">Add</button>
        </form>
      )}

      {open.length === 0 && (
        <button disabled={pending} onClick={() => run(() => noHomeworkToday(personId, !none))} className="ml-10 mt-2 text-[12px] font-bold uppercase tracking-wide text-muted underline-offset-4 hover:underline">
          {none ? "Actually, I have some" : "No homework today"}
        </button>
      )}
    </li>
  );
}
