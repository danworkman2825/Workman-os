"use client";

import { useOptimistic, useTransition } from "react";
import { toggleDone } from "@/app/actions";
import { PillarTag } from "@/components/ui";
import type { Pillar } from "@/lib/types";

export function TaskRow({ id, title, pillar, done }: { id: string; title: string; pillar: Pillar; done: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(done);
  const [, start] = useTransition();
  return (
    <li className="border-b border-line last:border-0">
      <button
        onClick={() =>
          start(async () => {
            setOptimistic(!optimistic);
            await toggleDone(id, !optimistic);
          })
        }
        aria-pressed={optimistic}
        className="flex min-h-[60px] w-full items-center gap-4 px-1 py-3 text-left"
      >
        <span
          className={`grid h-8 w-8 flex-none place-items-center rounded-full border-2 ${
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
        <span className={`flex-1 text-[16px] font-semibold ${optimistic ? "text-muted line-through" : ""}`}>{title}</span>
        <PillarTag pillar={pillar} />
      </button>
    </li>
  );
}
