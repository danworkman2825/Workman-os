"use client";

import { useOptimistic, useTransition } from "react";
import { toggleDone } from "@/app/actions";
import { DoneGlyph } from "@/components/kid-theme";
import type { KidTheme } from "@/lib/kid-themes";
import { PillarPill } from "@/components/ui";
import { PILLAR_LETTER, type Pillar } from "@/lib/types";

export function TaskRow({ id, title, pillar, done, theme = null, points = 1 }: { id: string; title: string; pillar?: Pillar | null; done: boolean; theme?: KidTheme | null; points?: number }) {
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
          className={`grid h-7 w-7 flex-none place-items-center rounded-[9px] border-2 transition ${
            optimistic ? "border-[var(--wos-done,#1f9e6e)] bg-[var(--wos-done,#1f9e6e)] text-white" : "border-ring"
          }`}
          aria-hidden
        >
          {optimistic && <DoneGlyph theme={theme} />}
        </span>
        <span className={`flex-1 text-[15px] ${optimistic ? "text-muted line-through decoration-1" : "font-semibold"}`}>{title}</span>
        {pillar ? (
          <>
            {points !== 1 && (
              <span className={`flex-none rounded-full px-2 py-0.5 text-[12px] font-bold ${optimistic ? "bg-volt text-onvolt" : "bg-soft text-muted"}`} aria-label={`${points} points`}>+{points}</span>
            )}
            <PillarPill letter={PILLAR_LETTER[pillar]} />
          </>
        ) : (
          <span className={`flex-none rounded-full px-2 py-0.5 text-[12px] font-bold ${optimistic ? "bg-volt text-onvolt" : "bg-soft text-muted"}`} aria-label={`${points} ${points === 1 ? "point" : "points"}`}>+{points}</span>
        )}
      </button>
    </li>
  );
}
