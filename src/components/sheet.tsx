"use client";

import { useEffect, useId, useRef } from "react";

/** A panel that slides up on a phone and sits in the middle on an iPad. Esc, Close or a tap outside shuts it. */
export function Sheet({ title, busy = false, onClose, children }: { title: string; busy?: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = was; el?.close(); };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
      className="mx-auto mb-0 mt-auto max-h-[94dvh] w-full max-w-[520px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-card p-0 text-ink backdrop:bg-[#0d1917]/60 md:my-auto md:rounded-[26px]"
    >
      <div className="px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="display min-w-0 text-[25px]">{title}</h2>
          <button type="button" onClick={onClose} disabled={busy} className="-mr-2 min-h-11 flex-none px-2 text-[15px] font-bold text-muted">Close</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export const chip = (on: boolean) => `min-h-11 rounded-full border px-3.5 text-[14px] font-bold ${on ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`;
export const field = "w-full rounded-btn border border-ring bg-canvas px-3.5 py-3 text-[17px] font-semibold";
