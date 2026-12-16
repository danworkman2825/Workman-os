"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { InkCard } from "@/components/ui";
import type { ChatItem } from "@/lib/agent/history";
import type { Role } from "@/lib/types";
import { cancelAction, confirmAction, newChat } from "./actions";

type Ev =
  | { type: "status"; text: string }
  | { type: "text"; delta: string }
  | { type: "action"; action: { id: string; summary: string; status: "done" | "proposed" | "request" | "failed" } }
  | { type: "error"; message: string }
  | { type: "done" };

type Rec = { start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; interimResults: boolean; lang: string };

let seq = 0;
const uid = () => `local-${Date.now()}-${seq++}`;

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

export function Chat({ name, role, ready, initial, ideas, readAloud }: { name: string; role: Role; ready: boolean; initial: ChatItem[]; ideas: string[]; readAloud: boolean }) {
  const [items, setItems] = useState<ChatItem[]>(initial);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const [, startReset] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<Rec | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection only runs in the browser
    setCanListen(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, status]);

  async function send(raw: string) {
    const msg = raw.trim();
    if (!msg || busy || !ready) return;
    setText("");
    setBusy(true);
    setStatus("Thinking");
    setItems((x) => [...x, { kind: "user", id: uid(), text: msg }]);
    let bubble: string | null = null;
    let said = "";
    const apply = (e: Ev) => {
      if (e.type === "status") setStatus(e.text);
      else if (e.type === "text") {
        said += e.delta;
        setStatus(null);
        if (!bubble) {
          const id = uid();
          bubble = id;
          setItems((x) => [...x, { kind: "scout", id, text: e.delta }]);
        } else {
          const id = bubble;
          setItems((x) => x.map((it) => (it.id === id && it.kind === "scout" ? { ...it, text: it.text + e.delta } : it)));
        }
      } else if (e.type === "action") {
        bubble = null;
        setItems((x) => [...x, { kind: "action", id: e.action.id || uid(), summary: e.action.summary, status: e.action.status }]);
      } else if (e.type === "error") {
        setItems((x) => [...x, { kind: "scout", id: uid(), text: e.message }]);
      }
    };
    try {
      const res = await fetch("/api/jarvis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: msg }) });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        apply({ type: "error", message: j.error ?? "Jarvis couldn't answer. Try again." });
      } else {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (line) apply(JSON.parse(line) as Ev);
          }
        }
      }
    } catch {
      apply({ type: "error", message: "Lost the connection. Try again." });
    } finally {
      setBusy(false);
      setStatus(null);
      if (readAloud && said) speak(said);
    }
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) return;
    if (listening) return recRef.current?.stop();
    const rec = new R();
    rec.lang = "en-US";
    rec.interimResults = true;
    let finalText = "";
    rec.onresult = (e) => {
      const parts = Array.from(e.results);
      const t = parts.map((r) => r[0].transcript).join(" ");
      setText(t);
      if (parts.every((r) => r.isFinal)) finalText = t;
    };
    rec.onend = () => {
      setListening(false);
      if (finalText && (role === "little" || role === "kid")) send(finalText);
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  const empty = items.length === 0;

  return (
    <>
      {empty && (
        <InkCard className="p-[18px]">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">Your family helper</p>
          <p className="display mt-1.5 text-[28px]">Hey {name}. What do you need?</p>
          <p className="mt-1.5 text-[13px] text-[#D6D7D9]">
            {role === "parent"
              ? "Ask, or tell Jarvis what to do: calendar, gigs, payday, goals, jobs."
              : role === "little"
                ? "Tap the mic and talk. Jarvis reads the answer out loud."
                : "Ask what's on, check off a job, grab a gig, or work on a goal."}
          </p>
          <div className="mt-3.5 flex flex-wrap gap-2">
            {ideas.map((s) => (
              <button
                key={s}
                disabled={!ready || busy}
                onClick={() => send(s)}
                className="rounded-full border border-white/25 px-3 py-1.5 text-left text-[13px] font-semibold text-white disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        </InkCard>
      )}

      <ol className="flex flex-col gap-2.5" aria-live="polite">
        {items.map((it) => (
          <Item key={it.id} item={it} onSpeak={role === "kid" || role === "little" ? speak : null} onChange={(next) => setItems((x) => x.map((y) => (y.id === it.id ? next : y)))} />
        ))}
        {status && (
          <li className="flex items-center gap-2 self-start px-1 text-[13px] font-semibold text-muted" role="status">
            <span className="flex gap-1" aria-hidden>
              <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink" />
              <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink [animation-delay:150ms]" />
              <i className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink [animation-delay:300ms]" />
            </span>
            {status}
          </li>
        )}
      </ol>
      <div ref={endRef} />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] -mx-5 mt-auto flex items-end gap-2 border-t border-line bg-canvas px-5 pb-3 pt-3 md:bottom-0 md:pb-[max(14px,env(safe-area-inset-bottom))]"
      >
        {!empty && (
          <button
            type="button"
            onClick={() => startReset(async () => { await newChat(); setItems([]); })}
            className="h-12 flex-none rounded-btn border border-line px-3 text-[11px] font-extrabold uppercase text-muted"
          >
            New
          </button>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
          rows={1}
          disabled={!ready}
          placeholder={ready ? (listening ? "Listening..." : "Ask Jarvis") : "Jarvis is almost ready"}
          aria-label="Message Jarvis"
          className="max-h-32 min-h-12 flex-1 resize-none rounded-btn border border-line bg-card px-3.5 py-3 text-[15px] font-medium outline-none focus:border-ink"
        />
        {canListen && (
          <button
            type="button"
            onClick={listen}
            disabled={!ready || busy}
            aria-label={listening ? "Stop listening" : "Talk to Jarvis"}
            className={`grid h-12 w-12 flex-none place-items-center rounded-btn border ${listening ? "border-ink bg-inv text-oninv" : "border-line bg-card"} disabled:opacity-50`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <rect x="9" y="3" width="6" height="12" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
        )}
        <button
          type="submit"
          disabled={!ready || busy || !text.trim()}
          aria-label="Send"
          className="grid h-12 w-12 flex-none place-items-center rounded-btn bg-volt text-onvolt disabled:opacity-40"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
    </>
  );
}

function Item({ item, onSpeak, onChange }: { item: ChatItem; onSpeak: ((t: string) => void) | null; onChange: (i: ChatItem) => void }) {
  const [pending, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  if (item.kind === "user")
    return <li className="max-w-[85%] self-end whitespace-pre-wrap rounded-card bg-inv px-3.5 py-2.5 text-[15px] font-medium text-oninv">{item.text}</li>;
  if (item.kind === "scout")
    return (
      <li className="group flex max-w-[92%] items-start gap-2 self-start">
        <div className="whitespace-pre-wrap rounded-card border border-line bg-card px-3.5 py-2.5 text-[15px] font-medium leading-snug">{item.text}</div>
        {onSpeak && <button onClick={() => onSpeak(item.text)} aria-label="Read it to me" className="mt-2 flex-none text-muted">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M11 5 6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
          </svg>
        </button>}
      </li>
    );

  if (item.status === "proposed")
    return (
      <li className="self-stretch rounded-card border-[1.5px] border-ink bg-card p-3.5">
        <p className="eyebrow">Confirm</p>
        <p className="mt-1 text-[15px] font-extrabold">{item.summary}</p>
        {note && <p className="mt-1 text-sm font-semibold text-muted">{note}</p>}
        <div className="mt-3 flex gap-2">
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await confirmAction(item.id);
                if (r.ok) onChange({ ...item, status: "confirmed", summary: r.summary });
                else setNote(r.message);
              })
            }
            className="flex-1 rounded-btn bg-volt py-3 text-sm font-black uppercase italic text-onvolt disabled:opacity-60"
          >
            Confirm
          </button>
          <button
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await cancelAction(item.id);
                onChange({ ...item, status: "cancelled", summary: r.ok ? r.summary : item.summary });
              })
            }
            className="rounded-btn border border-line px-4 py-3 text-sm font-bold uppercase text-muted disabled:opacity-60"
          >
            Cancel
          </button>
        </div>
      </li>
    );

  const tone =
    item.status === "failed" || item.status === "cancelled"
      ? "border border-line text-muted"
      : item.status === "request"
        ? "border-[1.5px] border-ink"
        : "bg-soft";
  const mark = item.status === "failed" ? "!" : item.status === "cancelled" ? "–" : item.status === "request" ? "↑" : "✓";
  return (
    <li className={`flex items-center gap-2.5 self-start rounded-btn px-3 py-2 text-[13px] font-bold ${tone}`}>
      <span className={`grid h-5 w-5 flex-none place-items-center rounded-[5px] text-[11px] font-black ${item.status === "done" || item.status === "confirmed" ? "bg-inv text-oninv" : "bg-card"}`} aria-hidden>
        {mark}
      </span>
      <span>{item.status === "cancelled" ? `Cancelled: ${item.summary}` : item.summary}</span>
    </li>
  );
}
