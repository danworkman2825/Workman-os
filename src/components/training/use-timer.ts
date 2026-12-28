"use client";

import { useEffect, useRef, useState } from "react";

/** A short beep, so a kid mid-plank across the room knows time's up. */
function beep(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    [0, 0.22].forEach((at) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.18, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.2);
    });
  } catch {}
}

/** One countdown, for rest and for timed moves. */
export function useTimer() {
  const [end, setEnd] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);
  const onEnd = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    if (!end) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [end]);
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
  useEffect(() => {
    if (end && left === 0) {
      navigator.vibrate?.([200, 100, 200]);
      beep(audio.current);
      const t = setTimeout(() => { setEnd(null); onEnd.current?.(); }, 1200);
      return () => clearTimeout(t);
    }
  }, [end, left]);
  return {
    left,
    total,
    running: end !== null,
    start: (s: number, done?: () => void) => {
      // Sound has to be switched on by a tap, and this is one.
      try { audio.current ??= new AudioContext(); void audio.current.resume(); } catch {}
      onEnd.current = done;
      setTotal(s);
      setNow(Date.now());
      setEnd(Date.now() + s * 1000);
    },
    stop: () => setEnd(null),
  };
}
