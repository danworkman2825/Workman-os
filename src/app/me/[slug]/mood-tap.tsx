"use client";

import { useOptimistic, useTransition } from "react";
import { logMood } from "@/app/actions";
import { MOODS, type Mood } from "@/lib/types";

const FACE: Record<Mood, string> = { rough: "Rough", meh: "Meh", okay: "Okay", good: "Good", great: "Great" };
const FILL = ["#ff998b", "#ffc185", "#ffda73", "#b6e67b", "#72dfbb"];
const MOUTH = ["M10 23Q16 15 22 23", "M11 21Q16 18 21 21", "M11 20H21", "M10 19Q16 26 22 19", "M9 18H23Q16 30 9 18Z"];

function Face({ i }: { i: number }) {
  return (
    <svg viewBox="0 0 32 32" width="38" height="38" aria-hidden>
      <circle cx="16" cy="16" r="15.4" fill={FILL[i]} />
      <g fill="#372b23"><circle cx="10.8" cy="13.1" r="1.6" /><circle cx="21.2" cy="13.1" r="1.6" /></g>
      <path d={MOUTH[i]} stroke="#372b23" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill={i === 4 ? "#372b23" : "none"} />
    </svg>
  );
}

export function MoodTap({ personId, current, answered = false }: { personId: string; current: Mood | null; answered?: boolean }) {
  const [mood, setMood] = useOptimistic(current);
  const [, start] = useTransition();
  return (
    <section className="rounded-card border border-line bg-card p-[18px]">
      <h3 className="display text-[20px]">How are you feeling?</h3>
      <p className="mt-0.5 text-[14px] text-muted">Private to you and your parents</p>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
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
            className={`flex flex-col items-center gap-1.5 rounded-btn py-2.5 text-[13px] font-semibold transition active:scale-95 ${
              mood === m ? "bg-soft ring-2 ring-ink" : mood ? "opacity-55" : ""
            }`}
          >
            <Face i={i} />
            {FACE[m]}
          </button>
        ))}
      </div>
      {!mood && answered && <p className="mt-3 rounded-btn bg-soft px-3 py-2.5 text-[14px]">Thanks for checking in today. You can tap again if it changes.</p>}
      {mood && <p className="mt-3 rounded-btn bg-soft px-3 py-2.5 text-[14px]">{mood === "rough" || mood === "meh" ? "It's okay to have a hard day. Mom and Dad can see this." : "Thanks for checking in."}</p>}
    </section>
  );
}
