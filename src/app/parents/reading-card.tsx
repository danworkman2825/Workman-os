import Link from "next/link";
import { Avatar, Card, colorFor } from "@/components/ui";
import { MAX_MARKS, type Reading } from "@/lib/reading";
import type { Person } from "@/lib/types";
import { BookYes, MarksEditor, NextTower, RewardGiven, UndoBook } from "./reading-parts";

/** Manage: books waiting for a yes, the tower's rewards, and an undo for the last few books. */
export function ReadingParents({ people, data }: { people: Person[]; data: Reading }) {
  const { books, progress } = data;
  const who = (id: string) => people.find((p) => p.id === id);
  const waiting = books.filter((b) => b.status === "finished");
  const recent = [...progress.books].reverse().slice(0, 4);
  const nf = (n: number) => n.toLocaleString("en-US");

  return (
    <Card className="p-4">
      <div id="books" className="flex items-baseline justify-between">
        <p className="eyebrow">Family books</p>
        <Link href="/read" className="text-[14px] font-bold text-muted">See the tower →</Link>
      </div>
      <p className="mt-1.5 text-[15px]">
        <b>{nf(progress.pages)} pages, {progress.books.length} {progress.books.length === 1 ? "book" : "books"}.</b>{" "}
        <span className="text-muted">{progress.next ? `${nf(progress.left)} to go to ${progress.next.reward}.` : "The tower is at the top."}</span>
      </p>

      {waiting.map((b) => (
        <div key={b.id} className="mt-3 border-t border-line pt-3">
          <div className="flex items-center gap-3">
            <Avatar initials={who(b.personId)?.initials ?? "?"} size={38} color={colorFor(b.personId, people)} />
            <p className="min-w-0 text-[15px] font-bold">{who(b.personId)?.displayName ?? "Someone"} finished {b.title}</p>
          </div>
          <BookYes bookId={b.id} title={b.title} pages={b.pages} />
        </div>
      ))}

      <ul className="mt-3 border-t border-line">
        {progress.marks.map((m) => (
          <li key={m.at} className="flex min-h-[52px] items-center gap-3 border-b border-line py-1">
            <span className="w-14 flex-none text-[15px] font-extrabold">{nf(m.at)}</span>
            <span className="min-w-0 flex-1 text-[15px] font-bold">{m.reward}</span>
            {progress.pages >= m.at && (m.given ? <span className="flex items-center text-[14px] text-muted">Given<RewardGiven at={m.at} given /></span> : <RewardGiven at={m.at} given={false} />)}
          </li>
        ))}
      </ul>
      {progress.full && progress.owed.length === 0 && <NextTower />}
      <MarksEditor marks={progress.marks} max={MAX_MARKS} />

      {recent.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer py-2 text-[14px] font-bold text-muted">Counted one by mistake?</summary>
          <ul>
            {recent.map((b) => (
              <li key={b.id} className="flex items-center gap-3 border-t border-line">
                <span className="min-w-0 flex-1 truncate text-[15px]"><b>{b.title}</b> <span className="text-muted">· {who(b.personId)?.displayName}, {b.pages} pages</span></span>
                <UndoBook bookId={b.id} title={b.title} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
