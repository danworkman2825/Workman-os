"use client";

import { useEffect, useState } from "react";
import { savePushSubscription } from "@/app/actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function toBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "checking" | "unsupported" | "install" | "off" | "on" | "blocked" | "error";

export function EnablePush() {
  const [state, setState] = useState<State>("checking");
  const [note, setNote] = useState("");

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !KEY) return setState("unsupported");
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (!("PushManager" in window)) return setState(ios && !standalone ? "install" : "unsupported");
      const reg = await navigator.serviceWorker.register("/sw.js");
      if (Notification.permission === "denied") return setState("blocked");
      setState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })();
  }, []);

  async function turnOn() {
    try {
      const reg = await navigator.serviceWorker.ready;
      if ((await Notification.requestPermission()) !== "granted") return setState("blocked");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(KEY) });
      const res = await savePushSubscription(JSON.parse(JSON.stringify(sub)));
      if (res.ok) setState("on");
      else {
        setState("error");
        setNote(res.reason === "demo" ? "Notifications need the live app." : res.reason);
      }
    } catch {
      setState("error");
      setNote("Something went wrong. Try again.");
    }
  }

  const text: Record<State, string> = {
    checking: "",
    unsupported: "This browser can't get notifications.",
    install: "On iPhone: tap Share, then Add to Home Screen. Open Workman from there to turn on notifications.",
    off: "Get a heads-up when a kid closes their ring.",
    on: "Notifications are on for this phone.",
    blocked: "Notifications are blocked. Turn them on in Settings, then Workman.",
    error: note,
  };

  if (state === "checking") return null;
  return (
    <section className="flex items-center justify-between gap-4 rounded-card border border-line bg-card p-4">
      <div>
        <p className="eyebrow">Notifications</p>
        <p className="mt-1 text-sm font-medium">{text[state]}</p>
      </div>
      {(state === "off" || state === "error") && (
        <button onClick={turnOn} className="flex-none rounded-btn bg-volt px-4 py-2.5 text-sm font-black uppercase italic text-onvolt">
          Turn on
        </button>
      )}
    </section>
  );
}
