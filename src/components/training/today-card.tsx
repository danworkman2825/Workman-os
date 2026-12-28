import Link from "next/link";
import { Thumb } from "@/components/training/video";
import { InkCard } from "@/components/ui";
import type { Today, TodayPart } from "@/lib/training/today";
import { moveKey, type Videos } from "@/lib/training/moves";

const Tick = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
    <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** "6 moves", or the moves themselves when there are only a few. */
function inside(p: TodayPart) {
  const items = p.blocks.flatMap((b) => b.items);
  // Says up front which part needs somebody, so the rest can be done alone while they wait.
  if (p.kind !== "jobs") return `${items.length} ${items.length === 1 ? "move" : "moves"}${items.some((i) => i.parent) ? " · with a grown-up" : ""}`;
  return p.jobs.length > 1 || p.jobs[0].title !== p.title ? p.jobs.map((j) => j.title).join(", ") : null;
}

/** The one card a kid needs: today's whole workout in a few numbered parts, and one Start button. */
export function TodayCard({ today, slug, videos, play = false }: { today: Today; slug: string; videos: Videos; play?: boolean }) {
  const href = `/train/${slug}/today`;
  const begun = today.doneKeys.length > 0;
  const cover = play ? today.session.blocks.flatMap((b) => b.items).map((i) => videos[moveKey(i.name)]).find(Boolean) : undefined;
  return (
    <InkCard className="p-5 md:p-7">
      {cover && <Link href={href} aria-hidden tabIndex={-1} className="mb-4 block"><Thumb video={cover} n={1} className="w-full" play={false} /></Link>}
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-[34px] md:text-[42px]">{today.title}</h2>
        <span className="flex-none text-base font-bold opacity-85">{today.done ? "Done" : `${today.minutes} min`}</span>
      </div>
      <ol className="mt-3">
        {today.parts.map((p, i) => (
          <li key={i} className="border-t border-white/15">
            <Link href={`${href}?part=${i}`} className="flex min-h-[72px] items-center gap-4 py-3">
              <span className={`grid h-11 w-11 flex-none place-items-center rounded-full text-lg font-extrabold ${p.done ? "bg-volt text-onvolt" : "bg-white/12"}`}>{p.done ? <Tick /> : i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold leading-snug">{p.title}{p.done && <span className="sr-only">, done</span>}</span>
                {inside(p) && <span className="block text-[15px] opacity-80">{inside(p)}</span>}
              </span>
              {!p.done && <span className="flex-none text-[15px] opacity-85">{p.minutes} min</span>}
            </Link>
          </li>
        ))}
      </ol>
      {!today.done && (
        <Link href={href} className={`mt-3 block rounded-card bg-volt text-center font-black text-onvolt active:scale-[0.98] ${play ? "py-6 text-[30px]" : "py-5 text-2xl"}`}>
          {begun ? "Keep going" : play ? "Play" : "Start"}
        </Link>
      )}
    </InkCard>
  );
}

/** Today's workout in one line, for the kid's own day page. */
export function TodayLine({ today, slug }: { today: Today; slug: string }) {
  const left = today.parts.filter((p) => !p.done).length;
  return (
    <section className="flex items-center gap-3 rounded-card border border-line bg-card p-4">
      <Link href={`/train/${slug}`} className="min-w-0 flex-1">
        <span className="eyebrow">Today&apos;s workout</span>
        <span className="display mt-1 block text-[24px]">{today.title}</span>
        <span className="block text-[14px] text-muted">
          {today.done ? "All done. Nice work!" : left < today.parts.length ? `${today.parts.length - left} of ${today.parts.length} parts done` : `${today.minutes} min · ${today.parts.length} ${today.parts.length === 1 ? "part" : "parts"}`}
        </span>
      </Link>
      {!today.done && <Link href={`/train/${slug}/today`} className="flex-none rounded-btn bg-inv px-5 py-3.5 text-sm font-black text-oninv">{today.doneKeys.length ? "Keep going" : "Start"}</Link>}
    </section>
  );
}
