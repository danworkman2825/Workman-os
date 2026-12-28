"use client";

import { useState, useTransition } from "react";
import { restoreJob } from "@/app/actions";

export function BringBack({ id, title }: { id: string; title: string }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await restoreJob(id).catch(() => ({ ok: false as const }));
          setFailed(!r.ok);
        })
      }
      aria-label={`Bring back ${title}`}
      className="min-h-11 flex-none rounded-full bg-volt px-4 text-[14px] font-bold text-onvolt disabled:opacity-60"
    >
      {pending ? "Bringing back" : failed ? "Try again" : "Bring back"}
    </button>
  );
}
