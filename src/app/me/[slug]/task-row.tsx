"use client";

import { useOptimistic, useTransition } from "react";
import { toggleDone } from "@/app/actions";
import { PillarPill } from "@/components/ui";
import { PILLAR_LETTER, type Pillar } from "@/lib/types";

export function TaskRow({ id, title, pillar, done }: { id: string; title: string; pillar?: Pillar | null; done: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(done);
  const [, start] = useTransition();
  return (
    <li className="border-t border-line first:border-0">
      <button
        onClick={() =>
          start(async () => {
            setOptimistic(!optimistic);
            await toggleDone(id, !optimistic);
          })
        }
        aria-pressed={optimistic}
        className="flex min-h-[54px] w-full items-center gap-3 py-2.5 text-left"
      >
        <span
          className={`grid h-7 w-7 flex-none place-items-center rounded-full border-2 ${
            optimistic ? "border-ink bg-ink text-oninv" : "border-ring"
          }`}
          aria-hidden
        >
          {optimistic && (
            <svg width="16" height="16" viewBox="0 0 16 16">
              <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <span className={`flex-1 text-[15px] ${optimistic ? "font-medium text-muted" : "font-bold"}`}>{title}</span>
        {pillar ? (
          <PillarPill letter={PILLAR_LETTER[pillar]} />
        ) : (
          <span className={`flex-none rounded-[6px] px-1.5 py-0.5 text-[11px] font-black italic ${optimistic ? "bg-volt text-onvolt" : "text-muted"}`} aria-label="1 point">+1</span>
        )}
      </button>
    </li>
  );
}
