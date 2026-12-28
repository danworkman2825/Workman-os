"use client";

import { useState, useTransition } from "react";
import { addBook, finishBook, removeBook } from "./actions";

const input = "h-12 w-full min-w-0 rounded-btn border-[1.5px] border-ring bg-canvas px-3.5 text-[17px] font-semibold outline-none focus:border-ink";
const digits = (s: string) => s.replace(/\D/g, "").slice(0, 4);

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
  return { pending, error, setError, run };
}
const Err = ({ e }: { e: string | null }) => (e ? <p role="alert" className="mt-2.5 text-[14px] font-bold text-[#C2410C]">{e}</p> : null);

/** Title, pages, done. Little ones are read to, so the words change for them. */
export function AddBook({ personId, readTo }: { personId: string; readTo: boolean }) {
  const { pending, error, setError, run } = useRun();
  const [title, setTitle] = useState("");
  const [pages, setPages] = useState("");
  const save = (finished: boolean) => {
    if (!title.trim()) return setError("What's the book called?");
    if (!Number(pages)) return setError("How many pages? The last page number is close enough.");
    run(() => addBook(personId, { title, pages, finished }), () => { setTitle(""); setPages(""); });
  };
  return (
    <form className="rounded-card border border-line bg-card p-[18px]" onSubmit={(e) => { e.preventDefault(); save(true); }}>
      <h2 className="display text-[21px]">{readTo ? "Add a book we read" : "Add a book"}</h2>
      <label className="mt-3 block text-[14px] font-bold">
        What&apos;s it called?
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoComplete="off" className={`${input} mt-1.5`} />
      </label>
      <div className="mt-3 flex items-end gap-3.5">
        <label className="block w-[112px] flex-none text-[14px] font-bold">
          Pages
          <input value={pages} onChange={(e) => setPages(digits(e.target.value))} inputMode="numeric" autoComplete="off" className={`${input} mt-1.5`} />
        </label>
        <p className="min-w-0 flex-1 pb-1 text-[14px] font-medium leading-snug text-muted">
          {Number(pages) ? <><b className="block text-[16px] text-ink">Adds {Number(pages).toLocaleString("en-US")} pages</b>to the tower</> : "Look at the number on the last page"}
        </p>
      </div>
      <button disabled={pending} className="mt-4 h-[52px] w-full rounded-btn bg-volt text-[17px] font-bold text-onvolt disabled:opacity-50">
        {pending ? "Saving…" : readTo ? "We read it!" : "I finished it!"}
      </button>
      {!readTo && (
        <button type="button" disabled={pending} onClick={() => save(false)} className="mt-1 h-11 w-full text-[15px] font-bold text-muted">
          I&apos;m still reading it
        </button>
      )}
      <Err e={error} />
    </form>
  );
}

/** A book on their list: one tap when it's finished. */
export function ReadingRow({ book }: { book: { id: string; title: string; pages: number | null } }) {
  const { pending, error, run } = useRun();
  const [pages, setPages] = useState("");
  const [sure, setSure] = useState(false);
  return (
    <li className="border-t border-line py-3.5 first:border-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold leading-tight">{book.title}</p>
          <p className="mt-0.5 text-[14px] text-muted">
            {book.pages ? `${book.pages.toLocaleString("en-US")} pages` : "Add the pages"}
            {" · "}
            <button type="button" disabled={pending} onClick={() => (sure ? run(() => removeBook(book.id)) : setSure(true))} className="-my-2 py-2 font-bold underline-offset-4 hover:underline">
              {sure ? "Tap again to take it off" : "Take it off"}
            </button>
          </p>
        </div>
        {!book.pages && <input value={pages} onChange={(e) => setPages(digits(e.target.value))} inputMode="numeric" aria-label={`Pages in ${book.title}`} placeholder="Pages" className={`${input} !w-20 !px-2.5`} />}
        <button disabled={pending} onClick={() => run(() => finishBook(book.id, pages))} className="h-11 flex-none rounded-btn bg-volt px-3.5 text-[14px] font-bold text-onvolt disabled:opacity-50">
          {pending ? "…" : "I finished it"}
        </button>
      </div>
      <Err e={error} />
    </li>
  );
}
