"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { APP_VERSION, VERSION_HEADER } from "@/lib/version";

// Screens where a reload would lose someone's place: a workout, a game, the draft, a review, a chat, a PIN.
const BUSY = /^\/(gym\/s\/|train\/[^/]+\/.|draft|me\/[^/]+\/(games\/.|pin)|mvscl\/review|jarvis|who\/|login|oauth\/|parents\/training\/[^/]+\/edit)/;
const TRIED = "wos-reloaded-for";
const RETRY_MS = 10 * 60_000;

/** One reload per new version (then a pause), so a bad deploy can never leave a phone reloading in a loop. */
function mayReloadFor(version: string) {
  try {
    const [tried, at] = (sessionStorage.getItem(TRIED) ?? "").split("|");
    if (tried === version && Date.now() - Number(at) < RETRY_MS) return false;
    sessionStorage.setItem(TRIED, `${version}|${Date.now()}`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps an open app current. A home-screen app is rarely closed: the phone brings back the old page, and
 * Vercel's skew protection keeps answering that page's taps from the version it was loaded from.
 * So when the app opens, comes back to the screen, or sits open, it asks which version is live
 * (which also warms the server for the next tap). New version: reload. Same version: refresh the family's data.
 * Neither happens while someone is typing, has a panel open, or is on a BUSY screen; it waits until they move on.
 */
export function StayCurrent() {
  const router = useRouter();
  const pathname = usePathname();
  const live = useRef<string>(APP_VERSION);
  const typed = useRef(false);
  const path = useRef(pathname);

  useEffect(() => {
    let lastCheck = 0;
    let lastTouch = 0;
    let retry = 0;

    const free = (idleMs: number) =>
      !typed.current && !BUSY.test(path.current) && Date.now() - lastTouch >= idleMs && !document.querySelector("dialog[open], [role=dialog], .fixed.inset-0");

    const check = async (gapMs: number, idleMs: number, refresh: boolean, again = true) => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < gapMs) return;
      lastCheck = Date.now();
      try {
        const res = await fetch("/api/warm", { cache: "no-store" });
        live.current = res.headers.get(VERSION_HEADER) ?? live.current;
      } catch {
        // A phone's connection is often still waking up when the app comes back: try once more.
        lastCheck = 0;
        if (again) retry = window.setTimeout(() => check(0, idleMs, refresh, false), 3000);
        return;
      }
      if (!free(idleMs)) return;
      if (live.current !== APP_VERSION) {
        if (mayReloadFor(live.current)) window.location.reload();
      } else if (refresh) router.refresh();
    };

    const onReturn = () => check(10_000, 15_000, true);
    const onTouch = () => { lastTouch = Date.now(); };
    const onInput = () => { typed.current = true; };

    check(0, 0, false);
    const timer = window.setInterval(() => check(60_000, 60_000, true), 4 * 60_000);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("pageshow", onReturn);
    document.addEventListener("pointerdown", onTouch, true);
    document.addEventListener("input", onInput, true);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(retry);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("pageshow", onReturn);
      document.removeEventListener("pointerdown", onTouch, true);
      document.removeEventListener("input", onInput, true);
    };
  }, [router]);

  // Moving to another screen is a safe moment to pick up a version that had to wait.
  useEffect(() => {
    if (path.current === pathname) return;
    path.current = pathname;
    typed.current = false;
    if (live.current !== APP_VERSION && !BUSY.test(pathname) && mayReloadFor(live.current)) window.location.reload();
  }, [pathname]);

  return null;
}
