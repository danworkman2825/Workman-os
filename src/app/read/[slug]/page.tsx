import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { KidThemeMark } from "@/components/kid-theme";
import { TowerWords } from "@/components/reading/cards";
import { MiniTower } from "@/components/reading/tower";
import { Card } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { requireFeature } from "@/lib/features";
import { loadReading, readToMe } from "@/lib/reading";
import { store } from "@/lib/store";
import { AddBook, ReadingRow } from "../parts";

/** My books: add one, finish one, and see it land on the family tower. */
export default async function MyBooks({ params }: PageProps<"/read/[slug]">) {
  await requireFeature("reading");
  const { slug } = await params;
  const dataP = loadReading();
  dataP.catch(() => {});
  const people = await store.people();
  const me = people.find((p) => p.slug === slug);
  if (!me || me.role === "kitchen" || me.role === "guest") notFound();
  if (!(await canActFor(me.id))) redirect(`/who/${slug}?next=/read/${slug}`);
  const { books, progress } = await dataP;

  const readTo = readToMe(me.role);
  const mine = books.filter((b) => b.personId === me.id);
  const now = mine.filter((b) => b.status === "reading");
  const waiting = mine.filter((b) => b.status === "finished");
  const counted = mine.filter((b) => b.status === "shelved").sort((a, b) => (b.countedAt ?? "").localeCompare(a.countedAt ?? ""));
  const pages = counted.reduce((s, b) => s + (b.pages ?? 0), 0);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[980px] flex-col gap-4 px-4 pb-12 pt-[max(20px,env(safe-area-inset-top))] md:px-8">
      <KidThemeMark slug={slug} />
      <header>
        <Link href={`/me/${slug}`} className="text-[14px] font-bold text-muted">← {me.displayName}&apos;s day</Link>
        <h1 className="display mt-2 text-[34px]">My books</h1>
      </header>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Link href="/read" className="flex items-end gap-3 overflow-hidden rounded-[22px] bg-pine px-[18px] pt-4 text-white">
            <span className="min-w-0 flex-1 self-center pb-4"><TowerWords progress={progress} /></span>
            <MiniTower progress={progress} people={people} height={130} width={84} />
          </Link>
          {waiting.map((b) => (
            <Card key={b.id} className="px-[18px] py-4">
              <p className="display text-[21px]">{readTo ? "Nice reading!" : "You finished it!"}</p>
              <p className="mt-1 text-[15px] text-muted"><b className="text-ink">{b.title}</b>{b.pages ? `, ${b.pages.toLocaleString("en-US")} pages,` : ""} goes on the tower when Mom or Dad says yes. Go tell them about it.</p>
            </Card>
          ))}
          <AddBook personId={me.id} readTo={readTo} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {now.length > 0 && (
            <Card className="px-[18px] pb-1 pt-4">
              <h2 className="display text-[21px]">Reading now</h2>
              <ul>{now.map((b) => <ReadingRow key={b.id} book={b} />)}</ul>
            </Card>
          )}
          <Card className="px-[18px] py-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="display text-[21px]">Finished</h2>
              {counted.length > 0 && <span className="text-[14px] text-muted">{counted.length} {counted.length === 1 ? "book" : "books"} · {pages.toLocaleString("en-US")} pages</span>}
            </div>
            {counted.length === 0 ? (
              <p className="mt-2 text-[15px] text-muted">{readTo ? "The books you read together show up here." : "Your first finished book goes here."}</p>
            ) : (
              <ul className="mt-1">
                {counted.map((b) => (
                  <li key={b.id} className="flex items-baseline justify-between gap-3 border-t border-line py-3 first:border-0">
                    <span className="min-w-0 text-[16px] font-bold leading-tight">{b.title}</span>
                    <span className="flex-none text-[14px] text-muted">{b.pages ? `${b.pages.toLocaleString("en-US")} pages` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </main>
  );
}
