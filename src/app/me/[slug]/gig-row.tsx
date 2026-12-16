"use client";

import { useTransition } from "react";
import { gigStep } from "@/app/actions";
import { dollars, type Gig } from "@/lib/types";

type Mode = "open" | "locked" | "mine" | "waiting";

export function GigRow({ gig, personId, mode, toGoal }: { gig: Gig; personId: string; mode: Mode; toGoal: string | null }) {
  const [pending, start] = useTransition();
  const act = (step: "claim" | "done" | "release") => start(() => gigStep(gig.id, personId, step));
  const sub = [toGoal ? `Pays into ${toGoal}` : null, gig.dueLabel].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3.5 border-t border-line py-3 first:border-0">
      <span className="display w-16 flex-none text-[24px]">{dollars(gig.payCents)}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-extrabold">{gig.title}</p>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
      {mode === "open" && (
        <button disabled={pending} onClick={() => act("claim")} className="rounded-btn bg-inv px-3.5 py-2.5 text-[11px] font-black uppercase italic text-oninv disabled:opacity-60">
          Claim
        </button>
      )}
      {mode === "locked" && <span className="flex-none text-[10px] font-extrabold uppercase text-muted">Locked</span>}
      {mode === "mine" && (
        <div className="flex gap-1.5">
          <button disabled={pending} onClick={() => act("release")} className="rounded-btn border border-line px-2.5 py-2.5 text-[11px] font-bold uppercase text-muted">
            Let go
          </button>
          <button disabled={pending} onClick={() => act("done")} className="rounded-btn bg-volt px-3.5 py-2.5 text-[11px] font-black uppercase italic text-onvolt disabled:opacity-60">
            Done
          </button>
        </div>
      )}
      {mode === "waiting" && <span className="flex-none rounded-[6px] bg-soft px-2 py-1 text-[10px] font-extrabold uppercase">Payday</span>}
    </li>
  );
}
