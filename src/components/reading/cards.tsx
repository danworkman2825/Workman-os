import Link from "next/link";
import { todayISO } from "@/lib/dates";
import { daysAgoISO, READ_TO_GOAL, readToMe, trailProgress, type Book, type ReadingLog, type Trail } from "@/lib/reading";
import type { Person } from "@/lib/types";
import { FamilyBookcase } from "./bookshelf";
import { TrailMap } from "./trail";

function MiniSpines({ n }: { n: number }) {
  const shown = Math.min(n, 9);
  return (
    <div className="flex h-[40px] items-end gap-[2px]" aria-hidden>
      {Array.from({ length: shown }, (_, i) => (
        <i key={i} className={`block w-[7px] rounded-t-[2px] ${i === shown - 1 ? "bg-volt" : i % 3 === 0 ? "bg-[#F4F4F5]" : i % 3 === 1 ? "bg-[#8A8C92]" : "bg-[#C9CBD0]"}`} style={{ height: 24 + ((i * 7) % 16) }} />
      ))}
      {shown === 0 && <i className="block h-[28px] w-[7px] rounded-t-[2px] border border-dashed border-[#5E6066]" />}
    </div>
  );
}

/** On a kid's day screen: their shelf at a glance and what to do next. */
export function MyReadingCard({ person, books, logs }: { person: Person; books: Book[]; logs: ReadingLog[] }) {
  const href = `/read/${person.slug}`;
  if (readToMe(person.role)) {
    const n = logs.filter((l) => l.personId === person.id && l.readTo).length;
    const today = logs.filter((l) => l.personId === person.id && l.readTo && l.onDate === todayISO()).length;
    return (
      <Link href={href} className="flex items-center gap-4 rounded-card bg-[#111214] p-4 text-white">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">Read to me · Mind</p>
          <p className="display mt-1 text-[24px]">{n} books</p>
          <p className="text-[12px] text-[#A9ABB1]">{today ? `${today} today. ` : ""}On the way to {READ_TO_GOAL.toLocaleString("en-US")}</p>
        </div>
        <span className="rounded-btn bg-volt px-3 py-2.5 text-[12px] font-black uppercase italic text-onvolt">+1 book</span>
      </Link>
    );
  }
  const mine = books.filter((b) => b.personId === person.id);
  const shelved = mine.filter((b) => b.status === "shelved").length;
  const tell = mine.find((b) => b.status === "finished" && !b.tellBest);
  const now = mine.find((b) => b.status === "reading");
  const todayMin = logs.filter((l) => l.personId === person.id && !l.readTo && l.onDate === todayISO()).reduce((s, l) => s + l.minutes, 0);
  return (
    <Link href={href} className="flex items-center gap-4 rounded-card bg-[#111214] p-4 text-white">
      <MiniSpines n={shelved} />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">My shelf · {shelved} {shelved === 1 ? "book" : "books"}</p>
        <p className="mt-1 truncate text-[15px] font-extrabold">
          {tell ? `Tell back ${tell.title}` : now ? now.title : "Start your next book"}
        </p>
        <p className="text-[12px] text-[#A9ABB1]">
          {tell ? "Three quick questions and it goes on your shelf" : now?.totalPages ? `Page ${now.currentPage} of ${now.totalPages}${todayMin ? ` · ${todayMin} min today` : ""}` : todayMin ? `${todayMin} min today` : "Reading at home moves the family trail"}
        </p>
      </div>
      <span className="rounded-btn bg-volt px-3 py-2.5 text-[12px] font-black uppercase italic text-onvolt">{tell ? "Tell it" : "Read"}</span>
    </Link>
  );
}

/** Kitchen board tile: a just-finished shout-out, and the family trail. */
export function KitchenReading({ books, logs, trail, people }: { books: Book[]; logs: ReadingLog[]; trail: Trail | null; people: Person[] }) {
  const since = daysAgoISO(3);
  const latest = books.filter((b) => b.status !== "reading" && (b.finishedOn ?? "") >= since).sort((a, b) => (b.finishedOn ?? "").localeCompare(a.finishedOn ?? ""))[0];
  const who = latest ? people.find((p) => p.id === latest.personId) : null;
  const pr = trail ? trailProgress(trail, logs) : null;
  const today = logs.filter((l) => l.onDate === todayISO()).reduce((s, l) => s + l.minutes, 0);
  return (
    <Link href="/read" className="block overflow-hidden rounded-card bg-[#0A0A0A] text-white">
      {latest && who ? (
        <div className="px-[18px] pt-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A9ABB1]">Just finished</p>
          <p className="display mt-1.5 text-[24px] text-volt">{who.displayName} finished {latest.title.replace(/ and the .*$/i, "")}</p>
          <p className="mt-1 text-[12px] text-[#A9ABB1]">{latest.title}{latest.totalPages ? ` · ${latest.totalPages} pages` : ""}</p>
        </div>
      ) : (
        <div className="px-[18px] pt-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#A9ABB1]">Reading club</p>
          <p className="display mt-1.5 text-[22px]">{today ? `${today} min read today` : "Who's reading tonight?"}</p>
        </div>
      )}
      {trail && pr ? (
        <>
          <div className="mt-2"><TrailMap trail={trail} minutes={pr.minutes} h={120} /></div>
          <div className="px-[18px] pb-4">
            <p className="text-[12px] font-extrabold">{trail.title} · {Math.round(pr.pct)}%</p>
            <p className="text-[11px] font-semibold text-[#A9ABB1]">{pr.next ? `${(pr.next.at - pr.minutes).toLocaleString("en-US")} min to ${pr.next.reward}` : "Made it"}</p>
          </div>
        </>
      ) : (
        <p className="px-[18px] pb-4 pt-2 text-[12px] text-[#A9ABB1]">Tap for everyone&apos;s shelf</p>
      )}
    </Link>
  );
}

/** Kitchen board: one family bookcase, a shelf per kid. Rome's shelf holds the books read to him. */
export function KitchenShelves({ books, logs, people }: { books: Book[]; logs: ReadingLog[]; people: Person[] }) {
  const rows = bookcaseRows(books, logs, people);
  if (!rows.length) return null;
  return (
    <section aria-label="The Workman shelf">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="display text-[22px]">Reading</h2>
        <Link href="/read" className="eyebrow">Reading club →</Link>
      </div>
      <Link href="/read" className="block">
        <FamilyBookcase rows={rows} />
      </Link>
    </section>
  );
}

/** A shelf per kid for the family bookcase. Rome's shelf holds the books read to him. */
export function bookcaseRows(books: Book[], logs: ReadingLog[], people: Person[]) {
  const kids = people.filter((p) => p.role === "teen" || p.role === "kid" || p.role === "little");
  return kids.map((p) => {
    if (readToMe(p.role)) {
      const mine = logs.filter((l) => l.personId === p.id && l.readTo);
      const titles = [...new Map(mine.filter((l) => l.title).map((l) => [l.title!.toLowerCase(), l.title!])).values()];
      return { id: p.id, name: p.displayName, note: `${mine.length} ${mine.length === 1 ? "book" : "books"}`, books: titles.slice(-10).map((t) => ({ id: t, title: t, pages: null, picture: true })), highlightId: mine[mine.length - 1]?.title ?? null };
    }
    const shelved = books.filter((b) => b.personId === p.id && b.status === "shelved").sort((a, b) => (a.finishedOn ?? "").localeCompare(b.finishedOn ?? ""));
    const waiting = books.filter((b) => b.personId === p.id && b.status === "finished").length;
    return {
      id: p.id,
      name: p.displayName,
      note: `${shelved.length} ${shelved.length === 1 ? "book" : "books"}${waiting ? ` · ${waiting} to shelve` : ""}`,
      books: shelved.slice(-14).map((b) => ({ id: b.id, title: b.title, pages: b.totalPages, seriesNo: b.seriesNo })),
      highlightId: shelved[shelved.length - 1]?.id ?? null,
    };
  });
}
