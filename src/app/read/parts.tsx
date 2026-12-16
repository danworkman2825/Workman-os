"use client";

import { useState, useTransition } from "react";
import { finishBook, logReading, readAloud, removeBook, startBook } from "./actions";

const input = "h-11 min-w-0 rounded-btn border px-3 text-[15px] font-semibold outline-none focus:border-ink";
const voltBtn = "rounded-btn bg-volt px-4 py-3 text-sm font-black uppercase italic text-onvolt disabled:opacity-40";

function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>, after?: () => void) =>
    start(async () => {
      setError(null);
      try {
        await fn();
        after?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "That didn't save. Try again.");
      }
    });
  return { pending, error, run };
}
const Err = ({ e }: { e: string | null }) => (e ? <p role="alert" className="mt-2 text-[13px] font-bold text-[#C2410C]">{e}</p> : null);

function Chips({ value, onChange, options, dark }: { value: number; onChange: (n: number) => void; options: number[]; dark?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Minutes">
      {options.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={value === m}
          onClick={() => onChange(m)}
          className={`h-10 min-w-[54px] rounded-full border-[1.5px] px-3 text-[13px] font-extrabold ${
            value === m ? "border-volt bg-volt text-onvolt" : dark ? "border-[#3A3B40] text-white" : "border-line text-ink"
          }`}
        >
          {m} min
        </button>
      ))}
    </div>
  );
}

/** A book I'm reading: log reading at home (minutes + the page I got to), or say I finished it. */
export function ReadingNow({ personId, book }: { personId: string; book: { id: string; title: string; author: string | null; currentPage: number; totalPages: number | null; hasMovie: boolean } }) {
  const { pending, error, run } = useRun();
  const [minutes, setMinutes] = useState(20);
  const [page, setPage] = useState<string>(book.currentPage ? String(book.currentPage) : "");
  const [finishing, setFinishing] = useState(false);
  const [saved, setSaved] = useState(false);
  const pct = book.totalPages ? Math.min(100, (book.currentPage / book.totalPages) * 100) : 0;

  return (
    <section className="rounded-card border border-line bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Reading now</p>
          <p className="mt-1 text-[17px] font-extrabold leading-tight">{book.title}</p>
          {book.author && <p className="text-[13px] font-semibold text-muted">{book.author}</p>}
        </div>
        {book.totalPages ? <p className="display flex-none text-[22px]">{Math.round(pct)}%</p> : null}
      </div>
      {book.totalPages ? (
        <>
          <div className="mt-3 h-[8px] overflow-hidden rounded bg-soft"><div className="h-full rounded bg-ink" style={{ width: `${pct}%` }} /></div>
          <p className="mt-1.5 text-[12px] font-bold text-muted">Page {book.currentPage} of {book.totalPages}</p>
        </>
      ) : null}

      {finishing ? (
        <TellBack bookId={book.id} hasMovie={book.hasMovie} onCancel={() => setFinishing(false)} />
      ) : (
        <form
          className="mt-4 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => logReading(personId, book.id, minutes, page === "" ? null : Number(page)), () => {
              setSaved(true);
              setTimeout(() => setSaved(false), 2500);
            });
          }}
        >
          <p className="text-[13px] font-extrabold">Read at home today</p>
          <div className="mt-2"><Chips value={minutes} onChange={setMinutes} options={[10, 15, 20, 30, 45]} /></div>
          <label className="mt-3 flex items-center gap-3 text-[13px] font-bold">
            I&apos;m on page
            <input value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" className={`${input} w-24 border-line bg-canvas`} aria-label="Page I'm on" />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button disabled={pending} className={voltBtn}>{saved ? "Logged" : `Log ${minutes} min`}</button>
            <button type="button" disabled={pending} onClick={() => setFinishing(true)} className="rounded-btn border-[1.5px] border-ink px-4 py-3 text-sm font-black uppercase italic">
              I finished it
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => { if (confirm(`Take ${book.title} off your list?`)) run(() => removeBook(book.id)); }}
              className="ml-auto text-[12px] font-bold uppercase tracking-wide text-muted"
            >
              Remove
            </button>
          </div>
          <Err e={error} />
        </form>
      )}
    </section>
  );
}

function Bolt({ on }: { on: boolean }) {
  return (
    <svg width="22" height="28" viewBox="0 0 18 22" aria-hidden>
      <path d="M10 0 1 13h6l-1 9 9-13H9z" fill={on ? "#D4FF3A" : "none"} stroke={on ? "#D4FF3A" : "#8A8C92"} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** Three questions before a book goes on the shelf. Mom or Dad read the answers. */
export function TellBack({ bookId, hasMovie, onCancel, dark }: { bookId: string; hasMovie: boolean; onCancel?: () => void; dark?: boolean }) {
  const { pending, error, run } = useRun();
  const [best, setBest] = useState("");
  const [team, setTeam] = useState("");
  const [rating, setRating] = useState(0);
  const [movie, setMovie] = useState(hasMovie);
  const field = `${input} w-full ${dark ? "border-[#3A3B40] bg-[#1A1B1E] text-white focus:border-volt" : "border-line bg-canvas"}`;
  return (
    <form
      className={`mt-4 flex flex-col gap-3 ${dark ? "" : "border-t border-line pt-4"}`}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => finishBook(bookId, { best, team, rating, hasMovie: movie }));
      }}
    >
      <p className={`text-[11px] font-bold uppercase tracking-[0.14em] ${dark ? "text-[#D6D7D9]" : "text-muted"}`}>Tell it back to put it on your shelf</p>
      <label className="flex flex-col gap-1.5 text-[14px] font-extrabold">
        <span><b className="mr-1.5 inline-grid h-6 w-6 place-items-center rounded-[6px] bg-volt text-[12px] italic text-onvolt">1</b>Best part of the book?</span>
        <textarea value={best} onChange={(e) => setBest(e.target.value)} maxLength={400} rows={3} className={`${field} h-auto py-2.5`} required />
      </label>
      <label className="flex flex-col gap-1.5 text-[14px] font-extrabold">
        <span><b className="mr-1.5 inline-grid h-6 w-6 place-items-center rounded-[6px] bg-volt text-[12px] italic text-onvolt">2</b>Who would you want on your team?</span>
        <input value={team} onChange={(e) => setTeam(e.target.value)} maxLength={80} className={field} required />
      </label>
      <div className="flex flex-col gap-1.5 text-[14px] font-extrabold">
        <span><b className="mr-1.5 inline-grid h-6 w-6 place-items-center rounded-[6px] bg-volt text-[12px] italic text-onvolt">3</b>Rate it</span>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} of 5`} onClick={() => setRating(n)} className="grid h-11 w-11 place-items-center">
              <Bolt on={n <= rating} />
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-[13px] font-bold">
        <input type="checkbox" checked={movie} onChange={(e) => setMovie(e.target.checked)} className="h-5 w-5 accent-[#D4FF3A]" />
        There&apos;s a movie of this book
      </label>
      <div className="flex gap-2">
        <button disabled={pending || !best.trim() || !team.trim() || !rating} className={`${voltBtn} flex-1 py-4`}>Send to Mom and Dad</button>
        {onCancel && <button type="button" onClick={onCancel} className="px-3 text-[12px] font-bold uppercase tracking-wide text-muted">Not yet</button>}
      </div>
      <Err e={error} />
    </form>
  );
}

/** Start a new book (or the next one in a series, prefilled). */
export function StartBook({ personId, preset, compact }: { personId: string; preset?: { title: string | null; series: string | null; seriesNo: number | null; pages: number | null }; compact?: boolean }) {
  const { pending, error, run } = useRun();
  const [open, setOpen] = useState(!compact);
  const [title, setTitle] = useState(preset?.title ?? "");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState(preset?.pages ? String(preset.pages) : "");
  const [series, setSeries] = useState(preset?.series ?? "");
  const [no, setNo] = useState(preset?.seriesNo ? String(preset.seriesNo) : "");
  const [movie, setMovie] = useState(false);
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="w-full rounded-card border-[1.5px] border-dashed border-ring px-4 py-4 text-left text-[14px] font-extrabold">
        + Start a new book
      </button>
    );
  return (
    <form
      className="rounded-card border border-line bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => startBook(personId, { title, author, pages, series, seriesNo: no, hasMovie: movie }), () => {
          setTitle(""); setAuthor(""); setPages(""); setSeries(""); setNo(""); setMovie(false);
          if (compact) setOpen(false);
        });
      }}
    >
      <p className="eyebrow">Start a book</p>
      <div className="mt-3 flex flex-col gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Book title" aria-label="Book title" className={`${input} border-line bg-canvas`} required />
        <div className="flex gap-2">
          <input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={80} placeholder="Author (optional)" aria-label="Author" className={`${input} flex-1 border-line bg-canvas`} />
          <input value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="Pages" aria-label="Pages" className={`${input} w-24 border-line bg-canvas`} />
        </div>
        <div className="flex gap-2">
          <input value={series} onChange={(e) => setSeries(e.target.value)} maxLength={60} placeholder="Series (optional)" aria-label="Series" className={`${input} flex-1 border-line bg-canvas`} />
          <input value={no} onChange={(e) => setNo(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" placeholder="Book #" aria-label="Book number in series" className={`${input} w-24 border-line bg-canvas`} />
        </div>
        <label className="flex items-center gap-2 text-[13px] font-bold">
          <input type="checkbox" checked={movie} onChange={(e) => setMovie(e.target.checked)} className="h-5 w-5 accent-[#D4FF3A]" />
          There&apos;s a movie of this book
        </label>
      </div>
      <div className="mt-3 flex gap-2">
        <button disabled={pending || !title.trim()} className={voltBtn}>Start reading</button>
        {compact && <button type="button" onClick={() => setOpen(false)} className="px-3 text-[12px] font-bold uppercase tracking-wide text-muted">Cancel</button>}
      </div>
      <Err e={error} />
    </form>
  );
}

/** One tap: a start-the-next-book button for a series. */
export function StartNext({ personId, title, series, no, pages }: { personId: string; title: string; series: string; no: number; pages: number | null }) {
  const { pending, error, run } = useRun();
  return (
    <>
      <button
        disabled={pending}
        onClick={() => run(() => startBook(personId, { title, series, seriesNo: no, pages, hasMovie: /harry potter/i.test(series) }))}
        className="rounded-btn bg-volt px-3 py-2 text-[12px] font-black uppercase italic text-onvolt disabled:opacity-40"
      >
        Start it
      </button>
      <Err e={error} />
    </>
  );
}

/** Reading at home without a particular book (magazine, school book, scriptures...). */
export function QuickLog({ personId }: { personId: string }) {
  const { pending, error, run } = useRun();
  const [minutes, setMinutes] = useState(20);
  const [saved, setSaved] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => logReading(personId, null, minutes), () => { setSaved(true); setTimeout(() => setSaved(false), 2500); });
      }}
      className="flex flex-col gap-3"
    >
      <Chips value={minutes} onChange={setMinutes} options={[10, 15, 20, 30, 45]} />
      <button disabled={pending} className={`${voltBtn} self-start`}>{saved ? "Logged" : `Log ${minutes} min`}</button>
      <Err e={error} />
    </form>
  );
}

/** Someone read to Rome. */
export function ReadAloudForm({ listenerId, listenerName, readers, dark }: { listenerId: string; listenerName: string; readers: { id: string; name: string }[]; dark?: boolean }) {
  const { pending, error, run } = useRun();
  const [title, setTitle] = useState("");
  const [reader, setReader] = useState(readers[0]?.id ?? "");
  const [minutes, setMinutes] = useState(10);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => readAloud(listenerId, reader || null, title, minutes), () => {
          setTitle("");
          setSaved(true);
          setTimeout(() => setSaved(false), 2500);
        });
      }}
    >
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Which book? (optional)" aria-label="Which book" className={`${input} ${dark ? "border-[#3A3B40] bg-[#1A1B1E] text-white placeholder:text-[#8A8C92] focus:border-volt" : "border-line bg-canvas"}`} />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Who read">
        {readers.map((r) => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={reader === r.id}
            onClick={() => setReader(r.id)}
            className={`h-10 rounded-full border-[1.5px] px-3.5 text-[13px] font-extrabold ${reader === r.id ? "border-volt bg-volt text-onvolt" : dark ? "border-[#3A3B40] text-white" : "border-line"}`}
          >
            {r.name}
          </button>
        ))}
      </div>
      <Chips value={minutes} onChange={setMinutes} options={[5, 10, 15, 20]} dark={dark} />
      <button disabled={pending || !reader} className={`${voltBtn} py-4`}>{saved ? "Logged" : `+1 book read to ${listenerName}`}</button>
      <Err e={error} />
    </form>
  );
}
