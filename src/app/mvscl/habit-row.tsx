"use client";

import { useOptimistic, useTransition } from "react";
import { toggleHabit } from "@/app/actions";

/** One daily pillar habit on the ink card. The letter square fills volt when it's done. */
export function HabitRow({ id, letter, title, done }: { id: string; letter: string; title: string; done: boolean }) {
  const [on, setOn] = useOptimistic(done);
  const [, start] = useTransition();
  return (
    <li className="border-t border-white/10 first:border-0">
      <button
        aria-pressed={on}
        onClick={() =>
          start(async () => {
            setOn(!on);
            await toggleHabit(id, !on);
          })
        }
        className="flex min-h-[52px] w-full items-center gap-3 py-2 text-left"
      >
        <span
          className={`grid h-8 w-8 flex-none place-items-center rounded-[8px] text-[14px] font-black italic ${
            on ? "bg-volt text-onvolt" : "border-[1.5px] border-white/35 text-white"
          }`}
          aria-hidden
        >
          {letter}
        </span>
        <span className={`flex-1 text-[15px] ${on ? "font-medium text-white/55 line-through decoration-white/30" : "font-bold"}`}>{title}</span>
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/45">{on ? "Done" : "Tap"}</span>
      </button>
    </li>
  );
}
