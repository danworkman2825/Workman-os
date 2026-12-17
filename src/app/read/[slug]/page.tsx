import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { notFound, redirect } from "next/navigation";
import { Avatar, InkCard, VoltBar } from "@/components/ui";
import { Bookshelf } from "@/components/reading/bookshelf";
import { TrailCard } from "@/components/reading/trail";
import { canActFor } from "@/lib/acting";
import { todayISO, weekStartISO } from "@/lib/dates";
import {
  bookPoints, daysAgoISO, FINISH_REWARD_DETAIL, FINISH_REWARD_LABEL, levelFor, loadReading, nextInSeries, READ_TO_GOAL, readToMe, seriesLength, yearStart,
} from "@/lib/reading";
import { store } from "@/lib/store";
import { QuickLog, ReadAloudForm, ReadingNow, StartBook, StartNext, TellBack } from "../parts";

export default async function MyShelf({ params }: PageProps<"/read/[slug]">) {
  await requireFeature("reading");
  const { slug } = await params;
  const dataP = loadReading();
  dataP.catch(() => {});
  const people = await store.people();
  const me = people.find((p) => p.slug === slug);
  if (!me || me.role === "kitchen" || me.role === "guest") notFound();
  if (!(await canActFor(me.id))) redirect(`/who/${slug}?next=/read/${slug}`);
  const { books, logs, trail, finishReward } = await dataP;
  const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? "Someone";

  if (readToMe(me.role)) {
    const mine = logs.filter((l) => l.personId === me.id && l.readTo);
    const titles = [...new Map(mine.filter((l) => l.title).map((l) => [l.title!.toLowerCase(), l.title!])).values()];
    const today = mine.filter((l) => l.onDate === todayISO()).length;
    return (
      <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
        <Link href={`/me/${slug}`} className="eyebrow">← {me.displayName}&apos;s day</Link>
        <header className="flex items-center gap-3">
          <Avatar initials={me.initials} size={44} />
          <div>
            <p className="eyebrow">{me.displayName} · Mind</p>
            <h1 className="display text-[38px]">Read to me</h1>
          </div>
        </header>
        <InkCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">1,000 books before kindergarten</p>
          <div className="mt-2 flex items-end gap-3">
            <span className="display text-[64px] leading-none">{mine.length}</span>
            <span className="pb-2 text-[13px] font-semibold text-[#D6D7D9]">books read to {me.displayName}{today ? ` · ${today} today` : ""}</span>
          </div>
          <div className="mt-3"><VoltBar pct={(mine.length / READ_TO_GOAL) * 100} /></div>
          <div className="mt-5 border-t border-white/10 pt-4">
            <ReadAloudForm
              listenerId={me.id}
              listenerName={me.displayName}
              readers={people.filter((p) => p.id !== me.id && p.role !== "kitchen" && p.role !== "guest" && p.role !== "little").map((p) => ({ id: p.id, name: p.displayName }))}
              dark
            />
            <p className="mt-3 text-[12px] font-semibold text-[#A9ABB1]">Leo, Rocky or Goldie earn 2 points every time they read to {me.displayName}.</p>
          </div>
        </InkCard>
        <section>
          <p className="eyebrow mb-2">{me.displayName}&apos;s favorites</p>
          <Bookshelf
            label={`${me.displayName}'s shelf`}
            books={titles.map((t) => ({ id: t, title: t, pages: null, picture: true }))}
            highlightId={mine.length ? mine[mine.length - 1].title : null}
            rowWidth={300}
            rowHeight={110}
            emptyText="Name the book when you log it"
          />
        </section>
        {mine.length > 0 && (
          <section className="rounded-card border border-line bg-card px-4 py-2">
            {mine.slice(-8).reverse().map((l) => (
              <div key={l.id} className="flex items-center justify-between border-t border-line py-2.5 text-[14px] first:border-0">
                <span className="font-bold">{l.title ?? "A book"}</span>
                <span className="text-[12px] font-semibold text-muted">{name(l.readerId)} · {l.minutes} min</span>
              </div>
            ))}
          </section>
        )}
        {trail && <TrailCard trail={trail} logs={logs} people={people} compact />}
      </main>
    );
  }

  const mine = books.filter((b) => b.personId === me.id);
  const shelved = mine.filter((b) => b.status === "shelved").sort((a, b) => (a.finishedOn ?? "").localeCompare(b.finishedOn ?? ""));
  const waiting = mine.filter((b) => b.status === "finished");
  const tellBack = waiting.find((b) => !b.tellBest);
  const now = mine.filter((b) => b.status === "reading");
  const year = yearStart();
  const thisYear = shelved.filter((b) => (b.finishedOn ?? "") >= year);
  const pages = thisYear.reduce((s, b) => s + (b.totalPages ?? 0), 0);
  const week = weekStartISO();
  const weekMin = logs.filter((l) => l.personId === me.id && !l.readTo && l.onDate >= week).reduce((s, l) => s + l.minutes, 0);
  const lvl = levelFor(shelved.length);
  const latest = shelved[shelved.length - 1] ?? null;
  const weekAgo = daysAgoISO(7);
  const fresh = (b: (typeof shelved)[number]) => (b.confirmedAt ?? "").slice(0, 10) >= weekAgo;
  const unlocks = shelved.filter((b) => fresh(b) || (finishReward !== "points" && !b.rewardDoneAt) || (b.hasMovie && !b.movieDoneAt)).slice(-3).reverse();
  // The next book in each series they've finished, unless it's already on their list.
  const nexts = shelved
    .concat(waiting)
    .map((b) => ({ b, n: nextInSeries(b) }))
    .filter((x): x is { b: typeof x.b; n: NonNullable<typeof x.n> } => Boolean(x.n))
    .filter(({ b, n }) => !mine.some((m) => m.series?.toLowerCase() === b.series?.toLowerCase() && (m.seriesNo ?? 0) >= n.no))
    .filter((x, i, arr) => arr.findIndex((y) => y.b.series?.toLowerCase() === x.b.series?.toLowerCase()) === i);
  const series = [...new Set(mine.filter((b) => b.series && seriesLength(b.series)).map((b) => b.series!))];

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href={`/me/${slug}`} className="eyebrow">← {me.displayName}&apos;s day</Link>
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{me.displayName} · Mind</p>
          <h1 className="display mt-1 text-[42px]">My shelf</h1>
        </div>
        <span className="mb-1 whitespace-nowrap rounded-full bg-volt px-3 py-1 text-xs font-extrabold text-onvolt">{lvl.name}</span>
      </header>

      <Bookshelf
        label={`${me.displayName}'s shelf`}
        books={shelved.map((b) => ({ id: b.id, title: b.title, pages: b.totalPages, seriesNo: b.seriesNo }))}
        waiting={waiting.map((b) => ({ id: b.id, title: b.title, pages: b.totalPages }))}
        highlightId={latest?.id}
        minRows={2}
      />

      <div className="grid grid-cols-3 gap-2">
        {[
          [String(thisYear.length), thisYear.length === 1 ? "book this year" : "books this year"],
          [pages.toLocaleString("en-US"), "pages"],
          [String(weekMin), "min this week"],
        ].map(([n, l]) => (
          <div key={l} className="rounded-card border border-line bg-card p-3">
            <p className="display text-[26px]">{n}</p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{l}</p>
          </div>
        ))}
      </div>
      {lvl.next && <p className="-mt-1 text-[13px] font-semibold text-muted">{lvl.next.left} more {lvl.next.left === 1 ? "book" : "books"} to {lvl.next.name}.</p>}

      {tellBack && (
        <InkCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">Book finished</p>
          <p className="display mt-2 text-[34px]">{tellBack.seriesNo === 1 ? "Book one down" : "You finished it"}</p>
          <p className="mt-1 text-[14px] font-semibold text-[#D6D7D9]">{tellBack.title}{tellBack.totalPages ? ` · ${tellBack.totalPages} pages` : ""}</p>
          <TellBack bookId={tellBack.id} hasMovie={tellBack.hasMovie} dark />
        </InkCard>
      )}
      {waiting.filter((b) => b.tellBest).map((b) => (
        <section key={b.id} className="flex items-center gap-3 rounded-card border border-line bg-card p-4">
          <span className="h-3 w-3 flex-none rounded-full bg-volt" aria-hidden />
          <p className="text-[14px] font-bold">{b.title} is waiting for Mom or Dad to shelve it. <span className="text-muted">+{bookPoints(b.totalPages)} points when they do.</span></p>
        </section>
      ))}

      {unlocks.length > 0 && (
        <InkCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">Unlocked by finishing</p>
          <ul className="mt-1">
            {unlocks.flatMap((b) => [
              fresh(b) && b.points > 0 ? (
                <li key={`${b.id}p`} className="flex items-start gap-3 border-t border-white/10 py-3 first:border-0">
                  <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-[7px] bg-volt text-onvolt" aria-hidden>
                    <svg width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <div>
                    <p className="font-extrabold">+{b.points} points</p>
                    <p className="text-[12px] text-[#A9ABB1]">For {b.title} · spend them in the prize store</p>
                  </div>
                </li>
              ) : null,
              finishReward !== "points" && !b.rewardDoneAt ? (
                <li key={`${b.id}r`} className="flex items-start gap-3 border-t border-white/10 py-3 first:border-0">
                  <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-[7px] bg-volt text-onvolt" aria-hidden>
                    <svg width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <div>
                    <p className="font-extrabold">{FINISH_REWARD_LABEL[finishReward]}</p>
                    <p className="text-[12px] text-[#A9ABB1]">{FINISH_REWARD_DETAIL[finishReward]} · for {b.title}</p>
                  </div>
                </li>
              ) : null,
              b.hasMovie && !b.movieDoneAt ? (
                <li key={`${b.id}m`} className="flex items-start gap-3 border-t border-white/10 py-3 first:border-0">
                  <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-[7px] bg-volt text-onvolt" aria-hidden>
                    <svg width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                  <div>
                    <p className="font-extrabold">Watch the movie</p>
                    <p className="text-[12px] text-[#A9ABB1]">You read it first, now you&apos;ve earned the movie</p>
                  </div>
                </li>
              ) : null,
            ])}
          </ul>
        </InkCard>
      )}

      {nexts.map(({ b, n }) => (
        <section key={b.id} className="flex items-center gap-3 rounded-card border border-line bg-card p-4">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">Up next · {b.series} {n.no}</p>
            <p className="mt-1 text-[15px] font-extrabold leading-tight">{n.title ?? `${b.series}, book ${n.no}`}</p>
          </div>
          <StartNext personId={me.id} title={n.title ?? `${b.series} ${n.no}`} series={b.series!} no={n.no} pages={n.pages} />
        </section>
      ))}

      {now.map((b) => <ReadingNow key={b.id} personId={me.id} book={b} />)}

      {now.length === 0 ? (
        <StartBook personId={me.id} />
      ) : (
        <StartBook personId={me.id} compact />
      )}

      {people.filter((p) => readToMe(p.role)).map((l) => (
        <section key={l.id} className="rounded-card border border-line bg-card p-4">
          <p className="eyebrow">Read to {l.displayName} · +2 points</p>
          <p className="mb-3 mt-1 text-[13px] font-semibold text-muted">Every book you read to {l.displayName} counts toward 1,000 before kindergarten.</p>
          <ReadAloudForm listenerId={l.id} listenerName={l.displayName} readers={[{ id: me.id, name: me.displayName }]} />
        </section>
      ))}

      <section className="rounded-card border border-line bg-card p-4">
        <p className="eyebrow">Read something else at home?</p>
        <p className="mb-3 mt-1 text-[13px] font-semibold text-muted">School books, magazines, scriptures. It all moves the family trail.</p>
        <QuickLog personId={me.id} />
      </section>

      {series.map((s) => {
        const total = seriesLength(s)!;
        const got = new Set(shelved.filter((b) => b.series === s).map((b) => b.seriesNo)).size;
        return (
          <section key={s} className="rounded-card border border-line bg-card p-4">
            <div className="flex justify-between"><span className="eyebrow">Series · {s}</span><span className="text-[13px] font-extrabold">{got} of {total}</span></div>
            <div className="mt-2 flex gap-[3px]">{Array.from({ length: total }, (_, i) => <i key={i} className={`h-[6px] flex-1 rounded-[2px] ${i < got ? "bg-ink" : "bg-soft"}`} />)}</div>
          </section>
        );
      })}

      {trail && <TrailCard trail={trail} logs={logs} people={people} compact />}
    </main>
  );
}
