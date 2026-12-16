"use client";

import { useFormStatus } from "react-dom";

/** A submit button that locks while the form is sending, so a double tap can't send twice. */
export function SubmitButton({ children, pending, className }: { children: React.ReactNode; pending: string; className: string }) {
  const status = useFormStatus();
  return (
    <button type="submit" disabled={status.pending} aria-disabled={status.pending} className={`${className} disabled:opacity-60`}>
      {status.pending ? pending : children}
    </button>
  );
}
