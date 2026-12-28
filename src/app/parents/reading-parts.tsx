"use client";

import { useState, useTransition } from "react";
import { countBook, nextTower, notYet, rewardGiven, saveMarks } from "@/app/read/actions";

function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>, after?: () => void) =>
    start(async () => {
      setMsg(null);
      try {
        await fn();
        after?.();
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "That didn't save. Try again.");
      }
    });
  return { pending, msg, setMsg, run };
}
const field = "h-11 min-w-0 rounded-btn border border-ring bg-canvas px-3 text-[15px] font-semibold";
const Msg = ({ m }: { m: string | null }) => (m ? <p role="status" className="mt-2 text-[14px] font-bold text-muted">{m}</p> : null);

/** A finished book: fix the pages if they're off, then yes or not yet. */
export function BookYes({ bookId, title, pages }: { bookId: string; title: string; pages: number | null }) {
  const { pending, msg, run } = useRun();
  const [n, setN] = useState(pages ? String(pages) : "");
  return (
    <div>
      <div className="mt-3 flex items-center gap-2">
        <label className="flex items-center gap-2 text-[14px] text-muted">
          <input value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" aria-label={`Pages in ${title}`} className={`${field} w-[68px] text-ink`} />
          pages
        </label>
        <button disabled={pending || !Number(n)} onClick={() => run(() => countBook(bookId, n))} className="h-11 flex-1 whitespace-nowrap rounded-btn bg-volt px-3 text-[14px] font-bold text-onvolt disabled:opacity-50">Yes, count it</button>
        <button disabled={pending} onClick={() => run(() => notYet(bookId))} className="h-11 whitespace-nowrap rounded-btn border border-ring px-3 text-[14px] font-bold disabled:opacity-50">Not yet</button>
      </div>
      <Msg m={msg} />
    </div>
  );
}

export function UndoBook({ bookId, title }: { bookId: string; title: string }) {
  const { pending, run } = useRun();
  return <button disabled={pending} onClick={() => run(() => notYet(bookId))} aria-label={`Take ${title} off the tower`} className="h-11 flex-none px-2 text-[14px] font-bold text-muted disabled:opacity-50">Undo</button>;
}

export function RewardGiven({ at, given }: { at: number; given: boolean }) {
  const { pending, run } = useRun();
  return (
    <button disabled={pending} onClick={() => run(() => rewardGiven(at, !given))} className={`h-11 flex-none rounded-btn px-3.5 text-[14px] font-bold disabled:opacity-50 ${given ? "text-muted" : "bg-volt text-onvolt"}`}>
      {given ? "Undo" : "Reward given"}
    </button>
  );
}

export function MarksEditor({ marks, max }: { marks: { at: number; reward: string }[]; max: number }) {
  const { pending, msg, setMsg, run } = useRun();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<{ at: string; reward: string }[]>([]);
  const set = (i: number, patch: Partial<{ at: string; reward: string }>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  if (!open)
    return (
      <>
        <button onClick={() => { setMsg(null); setRows(marks.map((m) => ({ at: String(m.at), reward: m.reward }))); setOpen(true); }} className="mt-2 h-11 w-full rounded-btn border border-ring text-[15px] font-bold">Change the rewards</button>
        <Msg m={msg} />
      </>
    );
  return (
    <form className="mt-3 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); run(() => saveMarks(rows), () => { setOpen(false); setMsg("Rewards saved."); }); }}>
      <p className="text-[14px] text-muted">Pages, then what everyone gets. The top one finishes the tower.</p>
      {rows.map((r, i) => (
        <div key={i} className="flex gap-2">
          <input value={r.at} onChange={(e) => set(i, { at: e.target.value.replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" aria-label={`Reward ${i + 1} pages`} placeholder="Pages" className={`${field} w-[76px]`} />
          <input value={r.reward} onChange={(e) => set(i, { reward: e.target.value })} maxLength={60} aria-label={`Reward ${i + 1}`} placeholder="Reward" className={`${field} flex-1`} />
          <button type="button" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} aria-label={`Remove reward ${i + 1}`} className="h-11 w-9 text-[20px] font-bold text-muted">×</button>
        </div>
      ))}
      {rows.length < max && <button type="button" onClick={() => setRows((x) => [...x, { at: "", reward: "" }])} className="h-11 text-left text-[15px] font-bold text-muted">+ Add a reward</button>}
      <div className="flex gap-2">
        <button disabled={pending} className="h-11 flex-1 rounded-btn bg-inv text-[15px] font-bold text-oninv disabled:opacity-50">Save rewards</button>
        <button type="button" onClick={() => setOpen(false)} className="h-11 px-3 text-[15px] font-bold text-muted">Cancel</button>
      </div>
      <Msg m={msg} />
    </form>
  );
}

export function NextTower() {
  const { pending, msg, run } = useRun();
  const [sure, setSure] = useState(false);
  return (
    <div className="mt-3">
      <button disabled={pending} onClick={() => (sure ? run(nextTower) : setSure(true))} className="h-12 w-full rounded-btn bg-volt text-[15px] font-bold text-onvolt disabled:opacity-50">{sure ? "Tap again to start at zero" : "Start the next tower"}</button>
      <p className="mt-1.5 text-[13px] text-muted">Everyone keeps their finished books. The new tower starts empty with the same rewards.</p>
      <Msg m={msg} />
    </div>
  );
}
