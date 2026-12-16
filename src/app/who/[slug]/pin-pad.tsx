"use client";

import { useState, useTransition } from "react";
import { enterPin } from "@/app/actions";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function PinPad({ personId, slug, hasPin, nextPath }: { personId: string; slug: string; hasPin: boolean; nextPath?: string }) {
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const [pending, start] = useTransition();

  function submit(value: string) {
    start(async () => {
      const res = await enterPin(personId, slug, value, nextPath);
      if (res && !res.ok) {
        setWrong(true);
        setPin("");
      }
    });
  }

  if (!hasPin) {
    return (
      <button
        onClick={() => submit("")}
        disabled={pending}
        className="mt-4 w-full rounded-btn bg-volt py-5 text-lg font-black uppercase italic text-onvolt"
      >
        That&apos;s me
      </button>
    );
  }

  function press(k: string) {
    if (pending) return;
    setWrong(false);
    if (k === "del") return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPin(next);
    if (next.length === 4) submit(next);
  }

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <div className="flex gap-4" aria-label={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? "bg-ink" : "bg-ring"}`} />
        ))}
      </div>
      <p className="h-5 text-sm font-semibold text-muted" role="status">
        {wrong ? "Not quite. Try again." : "Enter your PIN"}
      </p>
      <div className="grid w-full grid-cols-3 gap-3">
        {KEYS.map((k, i) =>
          k === "" ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              onClick={() => press(k)}
              aria-label={k === "del" ? "Delete" : k}
              className="h-[72px] rounded-btn border border-line bg-card text-2xl font-extrabold active:bg-soft"
            >
              {k === "del" ? "⌫" : k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
