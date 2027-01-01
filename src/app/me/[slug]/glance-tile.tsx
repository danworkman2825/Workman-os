"use client";

import { useState, type ReactNode } from "react";
import { Sheet } from "@/components/sheet";

/** A tile on someone's own screen: a tap slides its details up, Close or a tap outside puts them away. */
export function GlanceTile({ title, tile, className = "", label, children }: { title: string; tile: ReactNode; className?: string; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(true)} className={`text-left transition active:scale-[0.98] ${className}`}>
        {tile}
      </button>
      {open && <Sheet title={title} onClose={() => setOpen(false)}>{children}</Sheet>}
    </>
  );
}
