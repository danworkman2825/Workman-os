"use client";
import { useEffect } from "react";

/**
 * Warms the server when the app opens or comes back to the screen, and every few minutes while it's
 * on screen (the kitchen iPad keeps it warm for everyone). Cheap: one tiny request, at most once a minute.
 */
export function KeepWarm() {
  useEffect(() => {
    let last = 0;
    const ping = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - last < 60_000) return;
      last = now;
      fetch("/api/warm", { cache: "no-store", keepalive: true }).catch(() => {});
    };
    const onVisible = () => ping();
    ping();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    window.addEventListener("focus", onVisible);
    const timer = window.setInterval(ping, 4 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("focus", onVisible);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
