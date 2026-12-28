import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { towerProgress, type Book, type Tower, type TowerProgress } from "@/lib/reading";
import type { Person } from "@/lib/types";
import { MiniTower } from "./tower";

const nf = (n: number) => n.toLocaleString("en-US");
const plural = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;

/** What the family is reading toward, in words. */
export function TowerWords({ progress }: { progress: TowerProgress }) {
  const reward = progress.owed[0]?.reward ?? progress.next?.reward;
  return (
    <>
      <span className="block text-[12px] font-bold uppercase tracking-[0.1em] text-white/70">{progress.owed.length ? "You earned it!" : progress.next ? "Next reward" : "Book tower"}</span>
      <span className="display mt-1.5 block text-[24px]">{reward ?? "Top of the tower!"}</span>
      <span className="mt-1.5 block text-[14px] font-medium text-white/75">
        {progress.owed.length ? `${nf(progress.pages)} pages read together` : progress.next ? `${nf(progress.left)} pages to go` : `${nf(progress.pages)} pages read together`}
      </span>
    </>
  );
}

/** Home: the family tower and the next reward. */
export function HomeTower({ books, tower, people }: { books: Book[]; tower: Tower; people: Person[] }) {
  const progress = towerProgress(tower, books);
  return (
    <Link href="/read" className="flex items-end gap-3 overflow-hidden rounded-card bg-pine px-[18px] pt-4 text-white transition active:scale-[0.99]">
      <span className="min-w-0 flex-1 self-center pb-4">
        <TowerWords progress={progress} />
        <span className="mt-3 flex items-center gap-1 text-[14px] font-bold text-volt">Family books · {progress.books.length} <ChevronRight size={16} aria-hidden /></span>
      </span>
      <MiniTower progress={progress} people={people} />
    </Link>
  );
}

/** A kid's day: what they're reading, or a nudge to add one. */
export function MyBooksCard({ person, books, tower, people }: { person: Person; books: Book[]; tower: Tower; people: Person[] }) {
  const progress = towerProgress(tower, books);
  const own = books.filter((b) => b.personId === person.id);
  const now = own.filter((b) => b.status === "reading").at(-1);
  const waiting = own.find((b) => b.status === "finished");
  const n = own.filter((b) => b.status === "shelved").length;
  return (
    <Link href={`/read/${person.slug}`} className="flex items-end gap-3 overflow-hidden rounded-card bg-pine px-[18px] pt-4 text-white transition active:scale-[0.99]">
      <span className="min-w-0 flex-1 self-center pb-4">
        <span className="block text-[12px] font-bold uppercase tracking-[0.1em] text-white/70">My books{n ? ` · ${plural(n)} finished` : ""}</span>
        <span className="display mt-1.5 line-clamp-2 text-[21px]">{waiting ? waiting.title : now ? now.title : "What are you reading?"}</span>
        <span className="mt-1.5 block text-[14px] font-medium text-white/75">
          {waiting ? "Waiting for Mom or Dad's yes" : progress.owed.length ? `We earned: ${progress.owed[0].reward}` : progress.next ? `${nf(progress.left)} pages to ${progress.next.reward}` : "Finished books go on the family tower"}
        </span>
        <span className="mt-3 inline-block rounded-btn bg-volt px-4 py-2.5 text-[14px] font-bold text-onvolt">{now && !waiting ? "I finished it" : "Add a book"}</span>
      </span>
      <MiniTower progress={progress} people={people} height={128} width={70} />
    </Link>
  );
}
