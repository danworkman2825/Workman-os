"use client";

import { useOptimistic, useTransition } from "react";
import { logMood } from "@/app/actions";
import { MOODS, type Mood } from "@/lib/types";

const FACE: Record<Mood, string> = { rough: "Rough", meh: "Meh", okay: "Okay", good: "Good", great: "Great" };

export function MoodTap({ personId, current }: { personId: string; current: Mood | null }) {
  const [mood, setMood] = useOptimistic(current);
  const [, start] = useTransition();
  return (
    <section className="rounded-card border border-line bg-card p-4">
      <p className="eyebrow mb-3 px-1">How are you feeling?</p>
      <div className="grid grid-cols-5 gap-2">
        {MOODS.map((m, i) => (
          <button
            key={m}
            onClick={() =>
              start(async () => {
                setMood(m);
                await logMood(personId, m);
              })
            }
            aria-pressed={mood === m}
            className={`flex flex-col items-center gap-1 rounded-btn py-3 text-xs font-bold uppercase tracking-wide ${
              mood === m ? "bg-volt text-onvolt" : "bg-canvas text-muted"
            }`}
          >
            <span className="text-lg font-black italic">{i + 1}</span>
            {FACE[m]}
          </button>
        ))}
      </div>
    </section>
  );
}
