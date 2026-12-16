"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Keeps a screen in step with Apple Calendar: checks every few minutes while it's open. */
export function CalendarPulse({ everyMs = 4 * 60 * 1000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch("/api/calendar/sync", { method: "POST" });
        if (res.ok && ((await res.json()) as { updated: number }).updated > 0) router.refresh();
      } catch {
        // offline: try again next tick
      } finally {
        busy = false;
      }
    };
    tick();
    const t = setInterval(tick, everyMs);
    const onShow = () => document.visibilityState === "visible" && tick();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [router, everyMs]);
  return null;
}
