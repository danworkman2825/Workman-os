"use client";

import { useState, useTransition } from "react";
import { askForPrize } from "@/app/prize-actions";

export function AskButton({ prizeId, personId }: { prizeId: string; personId: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "asked" | "short">("idle");
  if (state === "asked") return <p className="flex h-12 items-center text-[13px] font-extrabold uppercase">Asked. Mom or Dad will answer.</p>;
  return (
    <button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await askForPrize(prizeId, personId);
          setState(res.ok ? "asked" : "short");
        })
      }
      className="h-12 w-full rounded-btn bg-inv text-[14px] font-black uppercase italic text-oninv disabled:opacity-60"
    >
      {pending ? "Asking" : state === "short" ? "Not enough yet" : "Ask for it"}
    </button>
  );
}
