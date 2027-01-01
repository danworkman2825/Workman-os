"use client";

import { useOptimistic, useTransition } from "react";
import { sayTurnedIn } from "@/app/school-actions";

/** One tap says it's in. The tag stays until the school's site agrees. */
export function TurnedIn({ id, done, name }: { id: string; done: boolean; name: string }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useOptimistic(done);
  const say = (v: boolean) =>
    start(async () => {
      setSaid(v);
      await sayTurnedIn(id, v);
    });
  if (said)
    return (
      <span className="flex flex-none flex-col items-end">
        <span className="whitespace-nowrap rounded-full bg-soft px-2.5 py-1.5 text-[12px] font-bold">Waiting for Campus</span>
        <button disabled={pending} onClick={() => say(false)} aria-label={`Undo turned in: ${name}`} className="-mb-2 min-h-8 px-2.5 text-[12px] font-bold text-muted">Undo</button>
      </span>
    );
  return (
    <button disabled={pending} onClick={() => say(true)} aria-label={`I turned in ${name}`} className="min-h-11 flex-none whitespace-nowrap rounded-btn bg-inv px-3 text-[13px] font-bold text-oninv">
      I turned it in
    </button>
  );
}
