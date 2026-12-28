"use client";

import Link from "next/link";
import { useState } from "react";
import { KIND_LABEL } from "@/components/training/bits";
import { Thumb } from "@/components/training/video";
import type { Videos } from "@/lib/training/moves";
import type { Kind } from "@/lib/training/types";

export function Picker({ slug, moves, videos }: { slug: string; moves: { key: string; name: string; dose: string; kind: Kind }[]; videos: Videos }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [kind, setKind] = useState<Kind | null>(null);
  const kinds = [...new Set(moves.map((m) => m.kind))];
  const shown = moves.filter((m) => !kind || m.kind === kind);
  const full = picked.length >= 12;
  const chip = (on: boolean) => `min-h-11 flex-none rounded-full border px-4 text-sm font-bold ${on ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`;
  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-3.5 px-5 pb-44 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <Link href={`/train/${slug}`} className="eyebrow flex min-h-11 items-center self-start">← My gym</Link>
      <div>
        <h1 className="display text-[34px]">Pick your moves</h1>
        <p className="mt-1 text-sm font-semibold text-muted">Tap them in the order you want to do them.</p>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setKind(null)} aria-pressed={!kind} className={chip(!kind)}>All</button>
        {kinds.map((k) => <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={chip(kind === k)}>{KIND_LABEL[k]}</button>)}
      </div>
      <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((m) => {
          const at = picked.indexOf(m.key);
          return (
            <li key={m.key}>
              <button onClick={() => setPicked(at >= 0 ? picked.filter((k) => k !== m.key) : [...picked, m.key])} disabled={at < 0 && full} aria-pressed={at >= 0} className={`flex min-h-[72px] w-full items-center gap-3 rounded-card border-2 bg-card p-2.5 text-left disabled:opacity-50 ${at >= 0 ? "border-inv" : "border-line"}`}>
                {videos[m.key] && <Thumb video={videos[m.key]} n={0} className="w-[78px]" />}
                <span className="min-w-0 flex-1 pl-1"><span className="line-clamp-2 text-[15px] font-extrabold leading-snug">{m.name}</span><span className="block text-[13px] text-muted">{m.dose}</span></span>
                <span className={`grid h-9 w-9 flex-none place-items-center rounded-full border-2 text-sm font-black ${at >= 0 ? "border-inv bg-inv text-oninv" : "border-ring"}`}>{at >= 0 ? at + 1 : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-canvas/95 px-5 py-3 backdrop-blur">
        {picked.length ? (
          <Link href={`/train/${slug}/own?m=${picked.join(",")}`} className="mx-auto block max-w-[580px] rounded-btn bg-volt py-4 text-center text-base font-black text-onvolt">Start with {picked.length} {picked.length === 1 ? "move" : "moves"}</Link>
        ) : (
          <p className="mx-auto max-w-[580px] rounded-btn bg-soft py-4 text-center text-base font-bold text-muted">Pick at least one</p>
        )}
      </div>
    </main>
  );
}
