"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { removeWorkout } from "../actions";

/** The trash can on a workout. It asks once, right there in the row, before taking the workout out. */
export function RemoveButton({ personId, title, what }: { personId: string; title: string; what: { workoutId: string } | { sessionKey: string } }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(false);
  const [busy, run] = useTransition();
  if (!asking)
    return (
      <button type="button" onClick={() => setAsking(true)} aria-label={`Remove ${title}`} className="grid h-11 w-11 flex-none place-items-center rounded-full border border-ring bg-card">
        <Trash2 size={18} />
      </button>
    );
  return (
    <div role="group" aria-label={`Remove ${title}?`} className="basis-full border-t border-line pt-3">
      <p role={error ? "alert" : undefined} className="text-[14px] font-bold">{error ? "That didn't work. Check your connection and try again." : `Remove ${title}? You can bring it back any time.`}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => { setAsking(false); setError(false); }} className="min-h-12 rounded-btn border border-ring text-[15px] font-bold">Keep it</button>
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={() => run(async () => { try { await removeWorkout(personId, what); } catch { setError(true); } })}
          className="min-h-12 rounded-btn bg-inv text-[15px] font-extrabold text-oninv disabled:opacity-60"
        >
          {busy ? "Removing…" : "Remove"}
        </button>
      </div>
    </div>
  );
}
