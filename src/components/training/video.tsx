"use client";

import { useEffect, useRef, useState } from "react";
import { embedUrl, thumbUrl, type Video } from "@/lib/training/moves";

function PlayMark({ size }: { size: number }) {
  return (
    <span className="grid place-items-center rounded-[24%/34%] bg-[#e62117] text-white" style={{ width: size, height: size * 0.7 }} aria-hidden>
      <svg viewBox="0 0 10 10" width={size * 0.36} height={size * 0.36}><path d="M2 0.6v8.8L9.4 5z" fill="currentColor" /></svg>
    </span>
  );
}

/** A small picture for a move: the video's own picture, or the move's number when there's no video. */
export function Thumb({ video, n, className = "", play = true, small = false }: { video?: Video; n: number; className?: string; play?: boolean; small?: boolean }) {
  // Nothing in the list has a video: a plain number reads better than an empty picture.
  if (!video && small) return <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-soft font-display text-sm font-extrabold text-ink">{n}</span>;
  return (
    <span className={`relative block aspect-video flex-none overflow-hidden rounded-[10px] ${video ? "bg-black" : "bg-soft text-muted"} ${className}`}>
      {video ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own small picture; no need to re-serve it */}
          <img src={thumbUrl(video.id)} alt="" loading="lazy" className="h-full w-full object-cover" />
          {play && <span className="absolute bottom-1 left-1"><PlayMark size={22} /></span>}
        </>
      ) : (
        <span className="grid h-full place-items-center font-display text-lg font-extrabold">{n}</span>
      )}
    </span>
  );
}

/**
 * Plays a move's video inside the app. When it ends the player goes away and our own
 * "Watch again" picture comes back, so YouTube's suggestions never sit on the screen.
 */
export function VideoPlayer({ video, name, autoStart = false }: { video: Video; name: string; autoStart?: boolean }) {
  const [on, setOn] = useState(autoStart);
  const [seen, setSeen] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!on) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
      try {
        const m = (typeof e.data === "string" ? JSON.parse(e.data) : e.data) as { event?: string; info?: unknown };
        const state = m.event === "onStateChange" ? m.info : m.event === "infoDelivery" ? (m.info as { playerState?: number } | null)?.playerState : null;
        if (state === 0) { setOn(false); setSeen(true); }
      } catch {}
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [on]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-card bg-black">
      {on ? (
        <iframe
          ref={frame}
          src={embedUrl(video, true)}
          title={`How to: ${name}`}
          // YouTube only reports back to a page that says it's listening.
          onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: video.id, channel: "widget" }), "*")}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <button type="button" onClick={() => setOn(true)} className="absolute inset-0 h-full w-full" aria-label={`${seen ? "Watch again" : "Watch"}: ${name}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbUrl(video.id)} alt="" className="h-full w-full object-cover" />
          <span className="absolute inset-0 grid place-items-center bg-black/10"><PlayMark size={76} /></span>
          <span className="absolute bottom-3 left-3 rounded-full bg-black/75 px-3 py-1.5 text-xs font-extrabold text-white">{seen ? "Watch again" : "Watch how"}</span>
        </button>
      )}
    </div>
  );
}
