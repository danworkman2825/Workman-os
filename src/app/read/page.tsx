import Link from "next/link";
import { Avatar, Card, colorFor, InkCard } from "@/components/ui";
import { TowerWords } from "@/components/reading/cards";
import { TowerWall } from "@/components/reading/tower";
import { requireFeature } from "@/lib/features";
import { loadReading, readToMe } from "@/lib/reading";
import { store } from "@/lib/store";

/** Family books: the tower against its rewards, and who's building it. */
export default async function FamilyBooks() {
  await requireFeature("reading");
  const [people, { books, progress }] = await Promise.all([store.people(), loadReading()]);
  const readers = people.filter((p) => p.role !== "kitchen" && p.role !== "guest" && (p.role !== "parent" || books.some((b) => b.personId === p.id)));
  const n = progress.books.length;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[980px] flex-col gap-4 px-4 pb-12 pt-[max(20px,env(safe-area-inset-top))] md:px-8">
      <header>
        <Link href="/" className="text-[14px] font-bold text-muted">← Home</Link>
        <div className="mt-2 flex items-center justify-between gap-3">
          <h1 className="display text-[34px]">Family books</h1>
          <span className="rounded-full border border-line bg-card px-3.5 py-2 text-[14px] font-bold">{n} {n === 1 ? "book" : "books"}</span>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Card className="order-2 p-[18px] md:order-1">
          <p className="mb-2 text-[15px] text-muted"><b className="display text-[24px] text-ink">{progress.pages.toLocaleString("en-US")}</b> pages so far</p>
          <TowerWall progress={progress} people={people} />
        </Card>

        <div className="contents min-w-0 flex-col gap-4 md:order-2 md:flex">
          <InkCard className="order-1 p-[18px]"><TowerWords progress={progress} /></InkCard>
          <Card className="order-3 px-[18px] py-4">
            <h2 className="display text-[21px]">Who&apos;s building it</h2>
            <ul className="mt-1">
              {readers.map((p) => {
                const count = progress.books.filter((b) => b.personId === p.id).length;
                const now = books.filter((b) => b.personId === p.id && b.status === "reading").at(-1);
                const waiting = books.some((b) => b.personId === p.id && b.status === "finished");
                return (
                  <li key={p.id} className="border-t border-line first:border-0">
                    <Link href={`/read/${p.slug}`} className="flex items-center gap-3 py-3">
                      <Avatar initials={p.initials} size={42} color={colorFor(p.id, people)} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-bold">{p.displayName}</span>
                        <span className="block truncate text-[14px] text-muted">
                          {waiting ? "Just finished one!" : now ? `Reading ${now.title}` : readToMe(p.role) ? "Books we read together" : "Ready for a new book"}
                        </span>
                      </span>
                      <b className="flex-none text-[15px]">{count} {count === 1 ? "book" : "books"}</b>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>
    </main>
  );
}
