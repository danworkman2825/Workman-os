"use client";

import { useState, useTransition } from "react";
import { askMore, markReward, saveTrail, setFinishReward, shelveBook } from "@/app/read/actions";

function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>, ok?: string) =>
    start(async () => {
      setMsg(null);
      try {
        await fn();
        if (ok) setMsg(ok);
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "That didn't save.");
      }
    });
  return { pending, msg, run };
}

export function ShelveButtons({ bookId, points, kid }: { bookId: string; points: number; kid: string }) {
  const { pending, msg, run } = useRun();
  return (
    <div className="mt-3">
      <div className="flex gap-2">
        <button disabled={pending} onClick={() => run(() => shelveBook(bookId))} className="flex-1 rounded-btn bg-volt px-4 py-3 text-sm font-black uppercase italic text-onvolt disabled:opacity-40">
          Shelve it · +{points}
        </button>
        <button disabled={pending} onClick={() => run(() => askMore(bookId), `Sent. ${kid} will come tell you more.`)} className="rounded-btn border-[1.5px] border-ink px-4 py-3 text-sm font-black uppercase italic">
          Ask more
        </button>
      </div>
      {msg && <p className="mt-2 text-[12px] font-bold text-muted">{msg}</p>}
    </div>
  );
}

export function RewardDone({ bookId, which, label }: { bookId: string; which: "reward" | "movie"; label: string }) {
  const { pending, run } = useRun();
  return (
    <button disabled={pending} onClick={() => run(() => markReward(bookId, which, true))} className="rounded-btn border border-line px-3 py-2 text-[12px] font-extrabold uppercase">
      {label}
    </button>
  );
}

export function TrailEditor({ title, target, checkpoints }: { title: string; target: number; checkpoints: string }) {
  const { pending, msg, run } = useRun();
  const [open, setOpen] = useState(false);
  const [t, setT] = useState(title);
  const [n, setN] = useState(String(target));
  const [c, setC] = useState(checkpoints);
  const field = "rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold min-w-0";
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="text-[12px] font-bold uppercase tracking-wide text-muted underline-offset-4 hover:underline">
        Edit the trail and rewards
      </button>
    );
  return (
    <form
      className="mt-2 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveTrail({ title: t, target: n, checkpoints: c }), "Trail saved.");
      }}
    >
      <div className="flex gap-2">
        <input value={t} onChange={(e) => setT(e.target.value)} maxLength={60} aria-label="Trail name" placeholder="Trail name" className={`${field} flex-1`} />
        <input value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ""))} inputMode="numeric" aria-label="Total minutes" className={`${field} w-28`} />
      </div>
      <label className="text-[12px] font-bold text-muted">
        Rewards along the way, one per line: minutes, then the reward
        <textarea value={c} onChange={(e) => setC(e.target.value)} rows={5} className={`${field} mt-1 w-full font-mono text-[13px]`} />
      </label>
      <div className="flex items-center gap-2">
        <button disabled={pending} className="rounded-btn bg-inv px-4 py-2.5 text-sm font-black uppercase italic text-oninv">Save trail</button>
        <button type="button" onClick={() => setOpen(false)} className="px-2 text-[12px] font-bold uppercase text-muted">Close</button>
        {msg && <span className="text-[12px] font-bold text-muted">{msg}</span>}
      </div>
    </form>
  );
}

export function FinishRewardPick({ value, options }: { value: string; options: { id: string; label: string }[] }) {
  const { pending, run } = useRun();
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Reward for finishing a book">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          disabled={pending}
          onClick={() => run(() => setFinishReward(o.id as "book_date" | "points" | "activity"))}
          className={`rounded-full border-[1.5px] px-3 py-1.5 text-[12px] font-extrabold ${value === o.id ? "border-volt bg-volt text-onvolt" : "border-line"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
