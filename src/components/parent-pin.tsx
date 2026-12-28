"use client";

import { useState, useTransition } from "react";
import type { Confirm, SaveResult } from "@/app/draft/actions";
import { Avatar } from "@/components/ui";
import { Sheet } from "@/components/sheet";

export type Grownup = { id: string; name: string; initials: string; color: string };
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

/** On the shared iPad, a parent okays the change with their PIN. It's used for this one save and never stored on the device. */
export function ParentPin({ parents, onClose, onPin }: { parents: Grownup[]; onClose: () => void; onPin: (by: NonNullable<Confirm>) => Promise<SaveResult> }) {
  const [who, setWho] = useState<string | null>(parents.length === 1 ? parents[0].id : null);
  const [pin, setPin] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, run] = useTransition();

  const press = (k: string) => {
    if (busy || !who) return;
    setNote(null);
    if (k === "del") return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, 4);
    setPin(next);
    if (next.length < 4) return;
    run(async () => {
      const r = await onPin({ parentId: who, pin: next }).catch(() => ({ ok: false as const, reason: "That didn't save. Check your connection and try again." }));
      if (!r.ok) { setPin(""); setNote(r.reason); }
    });
  };

  return (
    <Sheet title="Parent okay" busy={busy} onClose={onClose}>
      {parents.length === 0 ? (
        <p className="mt-2 pb-4 text-[16px] text-muted">No parent PIN is set up yet. Do this from a parent&apos;s phone instead.</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {parents.map((p) => (
              <button key={p.id} type="button" aria-pressed={who === p.id} onClick={() => { setWho(p.id); setPin(""); setNote(null); }} className={`flex min-h-16 items-center justify-center gap-3 rounded-[14px] border-2 text-[17px] font-bold ${who === p.id ? "border-ink" : "border-line"}`}>
                <Avatar initials={p.initials} size={38} color={p.color} /> {p.name}
              </button>
            ))}
          </div>
          <div className="mt-5 flex justify-center gap-4" aria-label={`${pin.length} of 4 digits entered`}>
            {[0, 1, 2, 3].map((i) => <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? "bg-ink" : "bg-ring"}`} />)}
          </div>
          <p role="status" className="mt-3 min-h-6 text-center text-[15px] font-semibold text-muted">{busy ? "Saving" : note ?? (who ? "Enter your PIN" : "Who's okaying this?")}</p>
          <div className={`mt-2 grid grid-cols-3 gap-2.5 ${who ? "" : "opacity-40"}`}>
            {KEYS.map((k, i) =>
              k === "" ? <span key={i} /> : (
                <button key={i} type="button" disabled={!who || busy} onClick={() => press(k)} aria-label={k === "del" ? "Delete" : k} className="h-[60px] rounded-btn border border-line bg-card text-2xl font-extrabold active:bg-soft">
                  {k === "del" ? "⌫" : k}
                </button>
              ),
            )}
          </div>
        </>
      )}
    </Sheet>
  );
}
