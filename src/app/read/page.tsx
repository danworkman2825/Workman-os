import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { Avatar, InkCard } from "@/components/ui";
import { FamilyBookcase } from "@/components/reading/bookshelf";
import { bookcaseRows } from "@/components/reading/cards";
import { TrailCard } from "@/components/reading/trail";
import { daysAgoISO, loadReading, READ_TO_GOAL, readToMe, yearStart } from "@/lib/reading";
import { store } from "@/lib/store";

/** Reading club: the family's shelves, the latest finish, and the family trail. Works on the kitchen iPad. */
export default async function ReadingClub() {
  await requireFeature("reading");
  const [people, { books, logs, trail }] = await Promise.all([store.people(), loadReading()]);
  const readers = people.filter((p) => p.role !== "kitchen" && p.role !== "guest");
  const year = yearStart();
  const done = books.filter((b) => b.status !== "reading");
  const weekAgo = daysAgoISO(7);
  const latest = [...done].filter((b) => (b.finishedOn ?? "") >= weekAgo).sort((a, b) => (b.finishedOn ?? "").localeCompare(a.finishedOn ?? ""))[0] ?? null;
  const latestWho = latest ? people.find((p) => p.id === latest.personId) : null;
  const yearBooks = books.filter((b) => b.status === "shelved" && (b.finishedOn ?? "") >= year).length;
  const yearMin = logs.filter((l) => l.onDate >= year).reduce((s, l) => s + l.minutes, 0);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1240px] flex-col gap-5 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))] md:px-8">
      <Link href="/" className="eyebrow">← Board</Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Mind · the Workman shelf</p>
          <h1 className="display mt-1 text-[44px] md:text-[56px]">Reading club</h1>
        </div>
        <div className="flex gap-5">
          <div className="text-right"><p className="display text-[32px]">{yearBooks}</p><p className="eyebrow">books this year</p></div>
          <div className="text-right"><p className="display text-[32px]">{yearMin.toLocaleString("en-US")}</p><p className="eyebrow">min at home</p></div>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          {latest && latestWho && (
            <InkCard className="flex flex-col gap-4 p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">Just finished</p>
              <p className="display text-[44px] md:text-[60px]">{latestWho.displayName} finished {latest.title.replace(/ and the .*$/i, "")}</p>
              <p className="text-[15px] font-semibold text-[#D6D7D9]">
                {latest.title}{latest.totalPages ? ` · ${latest.totalPages} pages` : ""}
                {latest.status === "finished" ? " · ready to shelve" : ""}
              </p>
              {latest.tellBest && <p className="border-l-4 border-volt pl-3 text-[16px] font-semibold">&ldquo;{latest.tellBest}&rdquo;</p>}
              <Link href={`/read/${latestWho.slug}`} className="self-start rounded-btn bg-volt px-5 py-3.5 text-sm font-black uppercase italic text-onvolt">
                See {latestWho.displayName}&apos;s shelf
              </Link>
            </InkCard>
          )}
          {trail && <TrailCard trail={trail} logs={logs} people={people} />}
        </div>

        <section className="flex flex-col gap-3" aria-label="Everyone's shelf">
          <FamilyBookcase rows={bookcaseRows(books, logs, people).map((r) => ({ ...r }))} rowHeight={112} scale={0.9} />
          <div className="grid grid-cols-2 gap-2.5">
            {readers.filter((p) => p.role !== "parent" || books.some((b) => b.personId === p.id)).map((p) => {
              const now = books.find((b) => b.personId === p.id && b.status === "reading");
              const n = readToMe(p.role) ? logs.filter((l) => l.personId === p.id && l.readTo).length : null;
              return (
                <Link key={p.id} href={`/read/${p.slug}`} className="flex items-center gap-3 rounded-card border border-line bg-card p-3">
                  <Avatar initials={p.initials} size={36} />
                  <div className="min-w-0">
                    <p className="text-[14px] font-extrabold">{p.displayName}</p>
                    <p className="truncate text-[12px] font-semibold text-muted">
                      {n != null ? `${n} of ${READ_TO_GOAL.toLocaleString("en-US")} read to him` : now ? `Reading ${now.title}` : "Start a book"}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
