"use client";

import { useState, useTransition } from "react";
import { decideRequest } from "./actions";

const LABEL: Record<string, string> = { goal: "Goal", event: "Calendar", gig_idea: "Gig idea", help: "Needs you", safety: "Check on them", other: "Message" };

/** A kid's request that came in through Jarvis. One tap to say yes (Jarvis then does it) or not now. */
export function RequestCard({ id, who, summary, kind, canApprove, when }: { id: string; who: string; summary: string; kind: string; canApprove: boolean; when: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<string | null>(null);
  const decide = (yes: boolean) =>
    start(async () => {
      const r = await decideRequest(id, yes);
      setDone(r.ok ? (yes ? (canApprove ? `Done: ${r.summary}` : "Marked as seen") : "Answered: not this time") : r.message);
    });
  const urgent = kind === "safety";
  return (
    <li className="border-t border-line py-3 first:border-0">
      <div className="flex items-baseline justify-between gap-2">
        <span className={`rounded-[6px] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] ${urgent ? "bg-inv text-oninv" : "border border-line text-muted"}`}>
          {who} · {LABEL[kind] ?? "Request"}
        </span>
        <span className="text-[11px] font-semibold text-muted">{when}</span>
      </div>
      <p className="mt-1.5 text-[15px] font-extrabold">{summary}</p>
      {done ? (
        <p className="mt-1.5 text-sm font-semibold text-muted">{done}</p>
      ) : (
        <div className="mt-2.5 flex gap-2">
          <button disabled={pending} onClick={() => decide(true)} className="rounded-btn bg-inv px-4 py-2.5 text-[12px] font-black uppercase italic text-oninv disabled:opacity-60">
            {canApprove ? "Yes, do it" : "Got it"}
          </button>
          {canApprove && (
            <button disabled={pending} onClick={() => decide(false)} className="rounded-btn border border-line px-4 py-2.5 text-[12px] font-bold uppercase text-muted disabled:opacity-60">
              Not now
            </button>
          )}
        </div>
      )}
    </li>
  );
}
