import type { Book, TowerProgress } from "@/lib/reading";
import { colorFor, inkOn } from "@/lib/calendar/colors";
import type { Person } from "@/lib/types";

/** Finished books in a stack: one block per book, in its reader's color, as thick as its pages. */

const NUDGE = [0, 6, -8, 3, -4, 9, -3, 7, -6, 4, -7, 2];
const nf = (n: number) => n.toLocaleString("en-US");

function Stack({ books, people, scale, width, titles = false }: { books: Book[]; people: Person[]; scale: number; width: number; titles?: boolean }) {
  return (
    <div className="flex flex-col-reverse items-center" style={{ width: width + 20 }}>
      {books.map((b, i) => {
        const h = (b.pages ?? 0) * scale;
        const color = colorFor(b.personId, people);
        return (
          <div key={b.id} className="flex-none" style={{ height: h, width: width - (i % 3) * width * 0.07, transform: `translateX(${NUDGE[i % NUDGE.length] * (width / 150)}px)` }}>
            <div
              className="flex h-full items-center overflow-hidden rounded-[3px_5px_5px_3px] px-3"
              style={{
                height: h > 4 ? h - 1.5 : h,
                background: color,
                color: inkOn(color),
                boxShadow: h > 8 ? "inset 0 -3px 0 rgba(0,0,0,.16), inset 6px 0 0 rgba(255,255,255,.3)" : "inset 6px 0 0 rgba(255,255,255,.3)",
              }}
            >
              {titles && h >= 19 && <span className="truncate text-[12px] font-bold leading-none">{b.title}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Small tower for a dark card. It grows with the pages until it fills `height`. */
export function MiniTower({ progress, people, height = 150, width = 84 }: { progress: TowerProgress; people: Person[]; height?: number; width?: number }) {
  const scale = Math.min(0.15, height / Math.max(1, progress.pages));
  return (
    <div aria-hidden className="flex flex-none flex-col items-center justify-end">
      {progress.books.length ? (
        <Stack books={progress.books} people={people} scale={scale} width={width} />
      ) : (
        <div className="h-9 rounded-[4px] border-[1.5px] border-dashed border-white/40" style={{ width }} />
      )}
    </div>
  );
}

const LABEL = 58;

/** The whole tower against its marks, drawn to scale. */
export function TowerWall({ progress, people, height = 500 }: { progress: TowerProgress; people: Person[]; height?: number }) {
  const top = Math.max(progress.pages, progress.marks.at(-1)?.at ?? 0, 1);
  const scale = height / top;
  // Labels sit just above their line and move up when two marks are close together.
  const spots: { m: (typeof progress.marks)[number]; line: number; label: number }[] = [];
  for (const m of progress.marks) {
    const line = m.at * scale;
    spots.push({ m, line, label: Math.max(line, (spots.at(-1)?.label ?? -LABEL) + LABEL) });
  }
  const full = Math.max(height, (spots.at(-1)?.label ?? 0) + LABEL) + 6;
  return (
    <div>
      <p className="sr-only">
        {`${nf(progress.pages)} pages on the tower. ${progress.marks.map((m) => `${m.reward} at ${nf(m.at)} pages${progress.pages >= m.at ? ", reached" : ""}`).join(". ")}.`}
      </p>
      <div className="relative" style={{ height: full }} aria-hidden>
        {spots.map(({ m, line }) => (
          <i key={m.at} className={`absolute inset-x-0 border-t-2 border-dashed ${progress.pages >= m.at ? "border-[#239b6c]" : "border-ring"}`} style={{ bottom: line }} />
        ))}
        <div className="absolute bottom-0 left-0">
          {progress.books.length ? (
            <Stack books={progress.books} people={people} scale={scale} width={150} titles />
          ) : (
            <div className="ml-2 grid h-12 w-[150px] place-items-center rounded-[5px] border-2 border-dashed border-ring text-[13px] font-bold text-muted">First book here</div>
          )}
        </div>
        {spots.map(({ m, label }) => {
          const hit = progress.pages >= m.at;
          return (
            <div key={m.at} className="absolute right-0 flex w-[calc(100%-184px)] flex-col items-end justify-end pb-1 text-right" style={{ bottom: label, height: LABEL }}>
              <span className={`line-clamp-2 text-[14px] font-bold leading-tight ${hit ? "text-[#1f9e6e]" : ""}`}>{hit ? "✓ " : ""}{m.reward}</span>
              <span className="text-[12px] font-medium text-muted">{nf(m.at)} pages</span>
            </div>
          );
        })}
      </div>
      <div className="h-3 rounded-[4px] bg-pine" aria-hidden />
    </div>
  );
}
