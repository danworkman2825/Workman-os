"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Avatar } from "@/components/ui";
import { Thumb, VideoPlayer } from "@/components/training/video";
import { clock, moveKey, parseClock, parseYouTube, type Video, type Videos } from "@/lib/training/moves";
import type { Block, Item } from "@/lib/training/types";
import { backToOriginal, checkVideo, removeWorkout, saveWorkout } from "../../actions";

export type Start = {
  mode: "new" | "own" | "plan";
  workoutId?: string;
  sessionKey?: string;
  edited?: boolean;
  daily?: boolean;
  title: string;
  focus: string;
  minutes: number;
  days: number[];
  blocks: Block[];
};
type Known = Pick<Item, "name" | "dose" | "cue" | "rest" | "kind">;
/** A move in the flat list the parent sees. It remembers its section so the plan's sections survive an edit. */
type Row = { id: number; item: Item; block: string; note?: string };

const DAYS: [number, string][] = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];
const chip = (on: boolean) => `min-h-11 rounded-full border px-3.5 text-[14px] font-bold ${on ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`;
const field = "w-full min-w-0 rounded-btn border border-ring bg-canvas px-3.5 py-3 text-[17px] font-semibold";
const label = "mb-1.5 mt-4 block text-[14px] font-bold";

function toBlocks(rows: Row[]): Block[] {
  const out: Block[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && last.title === r.block) last.items.push(r.item);
    else out.push({ title: r.block, ...(r.note ? { note: r.note } : {}), items: [r.item] });
  }
  return out;
}

export function Builder({ kid, kids, start, videos: saved, known }: {
  kid: { id: string; name: string; slug: string };
  kids: { id: string; name: string; initials: string; color: string }[];
  start: Start;
  videos: Videos;
  known: Known[];
}) {
  const router = useRouter();
  const home = `/parents/training/${kid.slug}`;
  const nextId = useRef(1000);
  const [rows, setRows] = useState<Row[]>(() => start.blocks.flatMap((b) => b.items.map((item) => ({ item, block: b.title, note: b.note }))).map((r, id) => ({ ...r, id })));
  const [title, setTitle] = useState(start.title);
  const [minutes, setMinutes] = useState(String(start.minutes));
  const [days, setDays] = useState(start.days);
  const [who, setWho] = useState([kid.id]);
  const [scope, setScope] = useState<"week" | "on">("on");
  const [changed, setChanged] = useState<Record<string, Video | null>>({});
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState<Row | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [busy, run] = useTransition();
  const videoOf = (name: string) => { const k = moveKey(name); return k in changed ? changed[k] : saved[k] ?? null; };
  const edit = () => { setTouched(true); setError(null); };

  useEffect(() => {
    if (!touched) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [touched]);

  const move = (i: number, by: number) => {
    edit();
    setRows((r) => {
      const n = [...r];
      const [x] = n.splice(i, 1);
      n.splice(i + by, 0, x);
      // Crossing into another section makes it part of that one.
      const by2 = n[i + by + (by > 0 ? -1 : 1)];
      if (by2) n[i + by] = { ...x, block: by2.block, note: by2.note };
      return n;
    });
  };
  const put = (item: Item, video: Video | null, was: Row | null) => {
    edit();
    const last = rows.at(-1);
    if (was) setRows((r) => r.map((x) => (x.id === was.id ? { ...x, item } : x)));
    else setRows((r) => [...r, { id: nextId.current++, item, block: last?.block ?? "Workout", note: last?.note }]);
    setChanged((c) => ({ ...c, [moveKey(item.name)]: video }));
    setOpen(null);
  };

  const save = () => {
    if (!title.trim()) return setError("Give the workout a name.");
    if (!rows.length) return setError("Add at least one move.");
    run(async () => {
      const r = await saveWorkout({ personIds: start.mode === "new" ? who : [kid.id], workoutId: start.workoutId, sessionKey: start.sessionKey, scope: start.daily ? "on" : scope, title, focus: start.focus, minutes: Number(minutes), days, blocks: toBlocks(rows), videos: changed })
        .catch(() => ({ ok: false as const, error: "That didn't save. Check your connection and try again." }));
      if (!r.ok) return setError(r.error);
      setTouched(false);
      router.push(home);
    });
  };
  const then = (f: () => Promise<void>) => run(async () => {
    try { await f(); setTouched(false); router.push(home); } catch { setError("That didn't work. Check your connection and try again."); }
  });
  const names = kids.filter((k) => who.includes(k.id)).map((k) => k.name);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col px-5 pb-44 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href={home} onClick={(e) => { if (touched && !confirm("Leave without saving?")) e.preventDefault(); }} className="-ml-2 self-start px-2 py-2 text-[14px] font-bold text-muted">← {kid.name}&apos;s workouts</Link>
      <h1 className="display mt-1 text-[30px]">{start.mode === "new" ? "New workout" : "Edit workout"}</h1>

      <label className={label} htmlFor="w-title">Name</label>
      <input id="w-title" value={title} maxLength={80} onChange={(e) => { edit(); setTitle(e.target.value); }} placeholder="Like Backyard speed" autoComplete="off" className={`${field} bg-card`} />

      {start.mode === "new" && kids.length > 1 && (
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-[14px] font-bold">Who it&apos;s for</legend>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(72px,1fr))] gap-2">
            {kids.map((k) => {
              const on = who.includes(k.id);
              return (
                <button key={k.id} type="button" aria-pressed={on} onClick={() => { edit(); setWho(on ? (who.length > 1 ? who.filter((x) => x !== k.id) : who) : [...who, k.id]); }} className={`flex min-w-0 flex-col items-center gap-1 rounded-[14px] border-2 bg-card py-2 text-[14px] font-bold ${on ? "border-ink" : "border-line"}`}>
                  <Avatar initials={k.initials} size={34} color={k.color} />
                  <span className="max-w-full truncate px-1">{k.name}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {start.daily ? <p className="mt-4 text-[14px] text-muted">{kid.name} does this one every day.</p> : (
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-[14px] font-bold">{start.mode === "plan" ? "Day" : "Days"}</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {DAYS.map(([d, l]) => <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => { edit(); setDays(start.mode === "plan" ? [d] : days.includes(d) ? days.filter((x) => x !== d) : [...days, d]); }} className={`${chip(days.includes(d))} px-0! text-[13px]!`}>{l}</button>)}
          </div>
          {start.mode !== "plan" && <p className="mt-1.5 text-[13px] text-muted">{days.length ? "It counts toward their week on these days." : "No days picked: it's an extra they can do any day."}</p>}
        </fieldset>
      )}

      <label className={label} htmlFor="w-min">Minutes</label>
      <input id="w-min" inputMode="numeric" value={minutes} onChange={(e) => { edit(); setMinutes(e.target.value.replace(/\D/g, "").slice(0, 3)); }} className={`${field} max-w-[110px] bg-card`} />

      <h2 className="mb-1.5 mt-5 text-[14px] font-bold">Moves{rows.length > 0 && <span className="font-medium text-muted"> · tap one to change it or its video</span>}</h2>
      {rows.length > 0 && (
        <ul className="rounded-card border border-line bg-card px-3">
          {rows.map((r, i) => (
            <li key={r.id} className={i && rows[i - 1].block === r.block ? "border-t border-line" : ""}>
              {(i === 0 ? rows.some((x) => x.block !== r.block) : rows[i - 1].block !== r.block) && <p className={`eyebrow pt-3 ${i ? "border-t border-line" : ""}`}>{r.block}</p>}
              <div className="flex items-center gap-2 py-2.5">
                <button type="button" onClick={() => setOpen(r)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Edit ${r.item.name}`}>
                  <Thumb video={videoOf(r.item.name) ?? undefined} n={i + 1} className="w-[72px]" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[15px] font-bold leading-snug">{r.item.name}</span>
                    <span className="block text-[13px] text-muted">{r.item.dose}{videoOf(r.item.name) ? "" : " · add a video"}</span>
                  </span>
                </button>
                <span className="flex flex-none">
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${r.item.name} up`} className="grid h-11 w-9 place-items-center text-muted disabled:opacity-25"><ArrowUp size={18} /></button>
                  <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${r.item.name} down`} className="grid h-11 w-9 place-items-center text-muted disabled:opacity-25"><ArrowDown size={18} /></button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setOpen("new")} className="mt-3 min-h-[54px] rounded-btn border border-ring bg-card text-[16px] font-extrabold">+ Add a move</button>

      {start.mode === "plan" && !start.daily && (
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-[14px] font-bold">Use these changes</legend>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={scope === "on"} onClick={() => { edit(); setScope("on"); }} className={chip(scope === "on")}>Every week</button>
            <button type="button" aria-pressed={scope === "week"} onClick={() => { edit(); setScope("week"); }} className={chip(scope === "week")}>Just this week</button>
          </div>
          <p className="mt-1.5 text-[13px] text-muted">{scope === "week" ? "Next week goes back to the plan." : "It stays like this until you change it, instead of getting harder with the plan."} Videos stay with their moves either way.</p>
        </fieldset>
      )}
      {start.edited && <button type="button" disabled={busy} onClick={() => then(() => backToOriginal(kid.id, start.sessionKey!))} className="mt-3 min-h-11 text-[15px] font-bold text-muted">Go back to the plan&apos;s version</button>}
      {start.mode !== "new" && (asking ? (
        <div ref={(el) => el?.scrollIntoView({ block: "center" })} role="group" aria-label="Remove this workout?" className="mt-4 rounded-card border border-line bg-card p-4">
          <p className="text-[15px] font-bold">Remove {start.title}? You can bring it back any time.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className="min-h-12 rounded-btn border border-ring text-[15px] font-bold">Keep it</button>
            <button type="button" disabled={busy} onClick={() => then(() => removeWorkout(kid.id, start.mode === "own" ? { workoutId: start.workoutId! } : { sessionKey: start.sessionKey! }))} className="min-h-12 rounded-btn bg-inv text-[15px] font-extrabold text-oninv">Remove</button>
          </div>
        </div>
      ) : <button type="button" disabled={busy} onClick={() => setAsking(true)} className="mt-3 min-h-11 text-[15px] font-bold text-muted">Remove this workout</button>)}

      <div className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-canvas/95 px-5 py-3 backdrop-blur">
        <div className="mx-auto max-w-[580px]">
          {error && <p role="alert" className="mb-2 text-[14px] font-bold">{error}</p>}
          <button type="button" disabled={busy} onClick={save} className="w-full rounded-btn bg-volt py-4 text-base font-black text-onvolt disabled:opacity-60">{busy ? "Saving…" : `Save for ${start.mode === "new" ? names.join(names.length > 2 ? ", " : " and ") : kid.name}`}</button>
        </div>
      </div>

      {open && (
        <MoveSheet
          row={open === "new" ? null : open}
          videoOf={videoOf}
          known={known}
          onClose={() => setOpen(null)}
          onSave={(item, video) => put(item, video, open === "new" ? null : open)}
          onRemove={open === "new" ? undefined : () => { edit(); setRows((r) => r.filter((x) => x.id !== open.id)); setOpen(null); }}
        />
      )}
    </main>
  );
}

function MoveSheet({ row, videoOf, known, onClose, onSave, onRemove }: {
  row: Row | null;
  videoOf: (name: string) => Video | null;
  known: Known[];
  onClose: () => void;
  onSave: (item: Item, video: Video | null) => void;
  onRemove?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [item, setItem] = useState<Item>(row?.item ?? { name: "", dose: "", kind: "skill" });
  const [rest, setRest] = useState(row?.item.rest ? String(row.item.rest) : "");
  const first = row ? videoOf(row.item.name) : null;
  const [video, setVideo] = useState<Video | null>(first);
  const [link, setLink] = useState(first ? `https://youtu.be/${first.id}` : "");
  const [from, setFrom] = useState(first?.start ? clock(first.start) : "");
  const [to, setTo] = useState(first?.end ? clock(first.end) : "");
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, check] = useTransition();
  const ask = useRef(0);

  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = was; el?.close(); };
  }, []);

  const matches = useMemo(() => {
    const q = item.name.trim().toLowerCase();
    if (q.length < 2 || row) return [];
    return known.filter((k) => k.name.toLowerCase().includes(q) && k.name.toLowerCase() !== q).slice(0, 4);
  }, [item.name, known, row]);

  const showVideo = (v: Video | null) => {
    setVideo(v);
    setLink(v ? `https://youtu.be/${v.id}` : "");
    setFrom(v?.start ? clock(v.start) : "");
    setTo(v?.end ? clock(v.end) : "");
    setNote(null);
  };
  const paste = (raw: string) => {
    setLink(raw);
    setNote(null);
    setError(null);
    const turn = ++ask.current;
    if (!raw.trim()) return setVideo(null);
    const hit = parseYouTube(raw);
    if (!hit) {
      setVideo(null);
      if (raw.trim().length > 8) setNote({ bad: true, text: "That isn't a link to one YouTube video. In YouTube, tap Share, then Copy link." });
      return;
    }
    if (hit.id === video?.id) return;
    setVideo({ id: hit.id, title: null, start: hit.start, end: null });
    setFrom(hit.start ? clock(hit.start) : "");
    setTo("");
    check(async () => {
      const r = await checkVideo(hit.id).catch(() => ({ ok: true as const, title: null, sure: false }));
      if (turn !== ask.current) return;
      if (!r.ok) { setVideo(null); setNote({ bad: true, text: r.error }); return; }
      setVideo((v) => (v?.id === hit.id ? { ...v, title: r.title } : v));
      setNote(r.sure ? { bad: false, text: r.title ? `Found it: ${r.title}` : "Found it." } : { bad: false, text: "I couldn't reach YouTube to check this one. Press play below to make sure it works." });
    });
  };

  const save = () => {
    const name = item.name.trim();
    if (!name) return setError("Name the move.");
    if (note?.bad) return setError("Fix or clear the YouTube link first.");
    const start = from.trim() ? parseClock(from) : null, end = to.trim() ? parseClock(to) : null;
    if (video && ((from.trim() && start === null) || (to.trim() && end === null))) return setError("Write times like 0:14.");
    if (video && end !== null && end <= (start ?? 0)) return setError("The end time needs to come after the start.");
    const { rest: _, ...keep } = item;
    void _;
    const secs = Number(rest);
    onSave({ ...keep, name, dose: item.dose.trim() || "1 time", ...(secs >= 5 ? { rest: Math.min(900, secs) } : {}) }, video && { ...video, start, end });
  };
  const range = { start: parseClock(from) || null, end: parseClock(to) || null };

  return (
    <dialog
      ref={ref}
      aria-labelledby="move-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="mx-auto mb-0 mt-auto max-h-[94dvh] w-full max-w-[560px] overflow-y-auto overscroll-contain rounded-t-[26px] bg-card p-0 text-ink backdrop:bg-[#0d1917]/60 md:my-auto md:rounded-[26px]"
    >
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
        <div className="flex items-center justify-between">
          <h2 id="move-title" className="display text-[25px]">{row ? "Edit move" : "Add a move"}</h2>
          <button type="button" onClick={onClose} className="-mr-2 min-h-11 px-2 text-[15px] font-bold text-muted">Close</button>
        </div>

        <label className="mb-1.5 mt-2 block text-[14px] font-bold" htmlFor="m-name">Move</label>
        <input id="m-name" value={item.name} maxLength={120} autoComplete="off" onChange={(e) => { setError(null); setItem({ ...item, name: e.target.value }); }} placeholder="Like Side-to-side shuffle" className={field} />
        {matches.length > 0 && (
          <ul className="mt-1.5 overflow-hidden rounded-btn border border-line">
            {matches.map((k) => (
              <li key={k.name} className="border-t border-line first:border-0">
                <button type="button" onClick={() => { setItem({ ...k }); setRest(k.rest ? String(k.rest) : ""); showVideo(videoOf(k.name)); }} className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left">
                  <span className="min-w-0 flex-1 text-[15px] font-bold leading-snug">{k.name}</span>
                  <span className="flex-none text-[13px] text-muted">{videoOf(k.name) ? "has video" : k.dose}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-[1.5fr_1fr] gap-2.5">
          <div><label className={label} htmlFor="m-dose">How much</label><input id="m-dose" value={item.dose} maxLength={80} autoComplete="off" onChange={(e) => setItem({ ...item, dose: e.target.value })} placeholder="3 x 30s, or 4 times" className={field} /></div>
          <div><label className={label} htmlFor="m-rest">Rest, seconds</label><input id="m-rest" inputMode="numeric" value={rest} onChange={(e) => setRest(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="None" className={field} /></div>
        </div>
        <label className={label} htmlFor="m-cue">Tip for them</label>
        <input id="m-cue" value={item.cue ?? ""} maxLength={240} autoComplete="off" onChange={(e) => setItem({ ...item, cue: e.target.value })} placeholder="Stay low, quick feet" className={field} />

        <div className="mb-1.5 mt-4 flex items-baseline justify-between gap-3">
          <label className="text-[14px] font-bold" htmlFor="m-link">YouTube link</label>
          {item.name.trim() && (
            <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.name.trim()} for kids how to`)}`} target="_blank" rel="noreferrer" className="text-[14px] font-bold underline underline-offset-4">Find one on YouTube</a>
          )}
        </div>
        <input id="m-link" type="text" inputMode="url" value={link} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => paste(e.target.value)} placeholder="Paste a link" className={field} />
        <p role="status" className={`mt-1.5 text-[13px] ${note?.bad ? "font-bold text-ink" : "text-muted"}`}>{checking ? "Checking with YouTube…" : note?.text ?? "The same video shows up everywhere this move is used."}</p>
        {video && (
          <>
            <div className="mt-2.5"><VideoPlayer key={`${video.id}-${range.start}-${range.end}`} video={{ ...video, ...range }} name={item.name || "this move"} /></div>
            <div className="grid grid-cols-2 gap-2.5">
              <div><label className={label} htmlFor="m-from">Start at</label><input id="m-from" value={from} onChange={(e) => { setError(null); setFrom(e.target.value); }} placeholder="0:00" className={field} /></div>
              <div><label className={label} htmlFor="m-to">Stop at</label><input id="m-to" value={to} onChange={(e) => { setError(null); setTo(e.target.value); }} placeholder="The end" className={field} /></div>
            </div>
            <button type="button" onClick={() => { ask.current++; showVideo(null); }} className="mt-1 min-h-11 text-[14px] font-bold text-muted">Take the video off</button>
          </>
        )}

        {error && <p role="alert" className="mt-3 text-[14px] font-bold">{error}</p>}
        <button type="submit" disabled={checking} className="mt-4 w-full rounded-btn bg-volt py-4 text-base font-black text-onvolt disabled:opacity-60">{row ? "Done" : "Add it"}</button>
        {onRemove && <button type="button" onClick={onRemove} className="mt-1 min-h-11 w-full text-[15px] font-bold text-muted">Take this move out</button>}
      </form>
    </dialog>
  );
}
