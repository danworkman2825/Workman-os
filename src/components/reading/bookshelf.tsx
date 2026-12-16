/**
 * A literal bookshelf in the Workman look: an ink cabinet with planks, books standing on them
 * (height and thickness from the page count), the newest one in volt, a leaning book and a volt
 * bookend at the end of the last row, and empty slots waiting for the next books. A finished book
 * that a parent hasn't shelved yet lies flat on top of the cabinet.
 */

export type ShelfBook = { id: string; title: string; pages: number | null; seriesNo?: number | null; picture?: boolean };

const PALETTE = [
  { bg: "#F4F4F5", fg: "#111214", band: "#111214" },
  { bg: "#C9CBD0", fg: "#111214", band: "#111214" },
  { bg: "#5E6066", fg: "#FFFFFF", band: "#D6D7D9" },
  { bg: "#2C2D31", fg: "#FFFFFF", band: "#8A8C92" },
  { bg: "#E4E5E9", fg: "#111214", band: "#5E6066" },
] as const;
const VOLT = { bg: "#D4FF3A", fg: "#111214", band: "#111214" };

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** Short spine label: drop a leading series name ("Harry Potter and the ...") down to what matters. */
function spineLabel(title: string) {
  const t = title.replace(/^harry potter and the /i, "").replace(/^magic tree house:\s*/i, "").replace(/^the /i, "");
  return t.length > 28 ? `${t.slice(0, 26)}…` : t;
}
function size(b: ShelfBook, scale: number) {
  const h = hash(b.id + b.title);
  if (b.picture) return { w: Math.round((30 + (h % 12)) * scale), hPct: 60 + (h % 18) };
  const pages = b.pages ?? 150;
  const w = Math.max(18, Math.min(46, Math.round(14 + pages / 14)));
  return { w: Math.round(w * scale), hPct: 70 + (h % 26) };
}

function Spine({ b, hot, rowH, scale, lean }: { b: ShelfBook; hot: boolean; rowH: number; scale: number; lean?: boolean }) {
  const { w, hPct } = size(b, scale);
  const c = hot ? VOLT : PALETTE[hash(b.title) % PALETTE.length];
  const height = Math.round((rowH - 8) * (hPct / 100));
  return (
    <div
      title={b.title}
      className="relative flex flex-none flex-col items-center overflow-hidden"
      style={{
        width: w,
        height,
        background: c.bg,
        color: c.fg,
        borderRadius: "3px 3px 1px 1px",
        boxShadow: "inset -3px 0 0 rgba(0,0,0,.16), inset 2px 0 0 rgba(255,255,255,.18)",
        transform: lean ? "rotate(9deg)" : undefined,
        transformOrigin: "bottom left",
        marginLeft: lean ? 2 : 0,
      }}
    >
      <i className="mt-[6%] block h-[2px] w-[70%] opacity-60" style={{ background: c.band }} />
      <i className="mt-[2px] block h-[1px] w-[70%] opacity-40" style={{ background: c.band }} />
      <span
        className="flex-1 overflow-hidden whitespace-nowrap py-1 font-black uppercase italic leading-none"
        style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: Math.max(8, Math.min(11, w * 0.32)), letterSpacing: "0.03em" }}
      >
        {spineLabel(b.title)}
      </span>
      {b.seriesNo ? (
        <span className="mb-[5px] grid h-[14px] min-w-[14px] place-items-center rounded-[3px] px-[2px] text-[9px] font-black italic" style={{ background: c.band, color: c.bg }}>
          {b.seriesNo}
        </span>
      ) : (
        <i className="mb-[8%] block h-[2px] w-[70%] opacity-60" style={{ background: c.band }} />
      )}
    </div>
  );
}

function Ghost({ w, rowH }: { w: number; rowH: number }) {
  return <div className="flex-none rounded-[3px] border-[1.5px] border-dashed border-[#3A3B40]" style={{ width: w, height: Math.round((rowH - 8) * 0.8) }} aria-hidden />;
}

/** Pack books into rows that fit `rowWidth` pixels of spines. */
function pack(books: ShelfBook[], rowWidth: number, scale: number) {
  const rows: ShelfBook[][] = [[]];
  let used = 0;
  for (const b of books) {
    const w = size(b, scale).w + 3;
    if (used + w > rowWidth && rows[rows.length - 1].length) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1].push(b);
    used += w;
  }
  return rows;
}

export function Bookshelf({
  books,
  label,
  highlightId,
  waiting = [],
  rowWidth = 300,
  rowHeight = 132,
  minRows = 2,
  scale = 1,
  emptyText = "First book goes here",
}: {
  books: ShelfBook[];
  label?: string;
  highlightId?: string | null;
  waiting?: ShelfBook[];
  rowWidth?: number;
  rowHeight?: number;
  minRows?: number;
  scale?: number;
  emptyText?: string;
}) {
  const rows = pack(books, rowWidth, scale);
  while (rows.length < minRows) rows.push([]);
  const lastBookRow = rows.reduce((acc, r, i) => (r.length ? i : acc), -1);
  const ghostW = Math.round(30 * scale);

  return (
    <div className="select-none" role="img" aria-label={`${label ? `${label}: ` : ""}${books.length} book${books.length === 1 ? "" : "s"} on the shelf${waiting.length ? `, ${waiting.length} waiting to be shelved` : ""}`}>
      {/* Top of the cabinet: name plate and any finished book waiting for a parent, lying flat. */}
      <div className="flex min-h-[26px] items-end justify-between gap-2 px-2">
        <div className="flex flex-col items-start gap-[2px]">
          {waiting.map((b) => (
            <div key={b.id} className="flex items-center gap-2">
              <div
                className="flex h-[18px] items-center rounded-[2px_3px_3px_2px] bg-volt px-2 text-[9px] font-black uppercase italic tracking-wide text-onvolt"
                style={{ width: Math.max(110, Math.min(200, 90 + (b.pages ?? 150) / 4)), boxShadow: "inset 0 -3px 0 rgba(0,0,0,.18)" }}
              >
                <span className="truncate">{spineLabel(b.title)}</span>
              </div>
              <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">Ready to shelve</span>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-[10px] bg-[#111214] p-[7px] pb-0 shadow-[0_14px_30px_rgba(0,0,0,.18)]">
        {label && (
          <div className="flex items-center justify-between px-1.5 pb-1.5 pt-0.5">
            <span className="text-[10px] font-black uppercase italic tracking-[0.12em] text-white">{label}</span>
            <span className="h-[5px] w-5 rounded-sm bg-volt" aria-hidden />
          </div>
        )}
        {rows.map((row, i) => {
          const isLast = i === lastBookRow;
          return (
            <div key={i}>
              <div
                className="relative flex items-end gap-[3px] overflow-hidden rounded-t-[4px] px-[7px]"
                style={{ height: rowHeight, background: "linear-gradient(180deg,#1A1B1E 0%,#202125 100%)" }}
              >
                {row.map((b, j) => (
                  <Spine key={b.id} b={b} hot={b.id === highlightId} rowH={rowHeight} scale={scale} lean={isLast && j === row.length - 1 && row.length > 1} />
                ))}
                {isLast && (
                  <div className="ml-[14px] flex flex-none items-end" aria-hidden>
                    <div className="h-[46px] w-[7px] rounded-t-[2px] bg-volt" />
                    <div className="h-[7px] w-[18px] bg-volt" />
                  </div>
                )}
                {isLast && <div className="ml-[10px] flex items-end gap-[3px]">{[0, 1, 2].map((k) => <Ghost key={k} w={ghostW} rowH={rowHeight} />)}</div>}
                {row.length === 0 && (
                  <div className="flex flex-1 items-end gap-[3px]">
                    {Array.from({ length: i === lastBookRow + 1 ? 3 : 2 }, (_, k) => <Ghost key={k} w={ghostW} rowH={rowHeight} />)}
                    {books.length === 0 && i === 0 && (
                      <span className="mb-3 ml-2 text-[11px] font-extrabold uppercase italic tracking-wide text-[#8A8C92]">{emptyText}</span>
                    )}
                  </div>
                )}
              </div>
              {/* The plank */}
              <div className="-mx-[7px] h-[10px] rounded-[2px] bg-[#0A0A0B]" style={{ boxShadow: "inset 0 1px 0 #2C2D31" }} />
            </div>
          );
        })}
        <div className="h-[7px]" />
      </div>
      <div className="mx-3 flex justify-between" aria-hidden>
        <i className="block h-[8px] w-[14px] rounded-b-[3px] bg-[#111214]" />
        <i className="block h-[8px] w-[14px] rounded-b-[3px] bg-[#111214]" />
      </div>
    </div>
  );
}

/** One bookcase for the whole family: a shelf per person, name plate on the left, newest book in volt. */
export function FamilyBookcase({
  rows,
  rowHeight = 104,
  scale = 0.85,
}: {
  rows: { id: string; name: string; note: string; books: ShelfBook[]; highlightId?: string | null; href?: string }[];
  rowHeight?: number;
  scale?: number;
}) {
  const ghostW = Math.round(30 * scale);
  return (
    <div className="select-none" role="img" aria-label={`The family bookcase: ${rows.map((r) => `${r.name} ${r.note}`).join(", ")}`}>
      <div className="rounded-[12px] bg-[#111214] p-[9px] pb-0 shadow-[0_16px_36px_rgba(0,0,0,.2)]">
        <div className="flex items-center justify-between px-2 pb-2 pt-1">
          <span className="text-[11px] font-black uppercase italic tracking-[0.14em] text-white">The Workman shelf</span>
          <span className="h-[5px] w-6 rounded-sm bg-volt" aria-hidden />
        </div>
        {rows.map((r) => (
          <div key={r.id}>
            <div className="relative flex items-end gap-[3px] overflow-hidden rounded-t-[4px] pr-[7px]" style={{ height: rowHeight, background: "linear-gradient(180deg,#1A1B1E 0%,#202125 100%)" }}>
              <div className="mb-[10px] mr-3 flex w-[86px] flex-none flex-col self-end rounded-r-[4px] bg-[#0A0A0B] px-2.5 py-1.5">
                <span className="truncate text-[13px] font-black uppercase italic leading-tight text-white">{r.name}</span>
                <span className="truncate text-[10px] font-bold text-volt">{r.note}</span>
              </div>
              {r.books.map((b, j) => (
                <Spine key={b.id} b={b} hot={b.id === r.highlightId} rowH={rowHeight} scale={scale} lean={j === r.books.length - 1 && r.books.length > 1} />
              ))}
              {r.books.length > 0 && (
                <div className="ml-[14px] flex flex-none items-end" aria-hidden>
                  <div className="h-[40px] w-[7px] rounded-t-[2px] bg-volt" />
                  <div className="h-[7px] w-[16px] bg-volt" />
                </div>
              )}
              <div className="ml-[10px] flex items-end gap-[3px]">{[0, 1, 2, 3].map((k) => <Ghost key={k} w={ghostW} rowH={rowHeight} />)}</div>
            </div>
            <div className="-mx-[9px] h-[10px] rounded-[2px] bg-[#0A0A0B]" style={{ boxShadow: "inset 0 1px 0 #2C2D31" }} />
          </div>
        ))}
        <div className="h-[8px]" />
      </div>
      <div className="mx-4 flex justify-between" aria-hidden>
        <i className="block h-[9px] w-[16px] rounded-b-[3px] bg-[#111214]" />
        <i className="block h-[9px] w-[16px] rounded-b-[3px] bg-[#111214]" />
      </div>
    </div>
  );
}
