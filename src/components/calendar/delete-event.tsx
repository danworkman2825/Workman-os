"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { removeEvent, type FormState } from "@/app/calendar/actions";

const btn = "w-full rounded-btn border border-line bg-card px-4 py-3 text-sm font-black uppercase italic disabled:opacity-60";

function Choice({ scope, children }: { scope: "one" | "all"; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button type="submit" name="scope" value={scope} disabled={pending} className={btn}>{pending ? "Deleting…" : children}</button>;
}

export function DeleteEvent({ id, recurring, where }: { id: string; recurring: boolean; where: string }) {
  const [state, action] = useActionState<FormState, FormData>(removeEvent, { error: null });
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <p className="eyebrow">Delete{where ? ` (also removes it from ${where})` : ""}</p>
      {recurring ? (
        <div className="grid grid-cols-2 gap-2">
          <Choice scope="one">Just this one</Choice>
          <Choice scope="all">Every time</Choice>
        </div>
      ) : (
        <Choice scope="all">Delete event</Choice>
      )}
      {state.error && <p role="alert" className="text-sm font-bold">{state.error}</p>}
    </form>
  );
}
