import "server-only";
import { todayISO } from "./dates";
import { hasSupabase, supabaseServer } from "./supabase";

/**
 * Reading (Mind). Each kid keeps a Shelf: books they start, log reading at home against, finish,
 * "tell back" to a parent, and a parent shelves. Read-alouds to the little ones count too.
 * Minutes read at home move the whole family along the active Trail.
 */

export type BookStatus = "reading" | "finished" | "shelved";
export type Book = {
  id: string;
  personId: string;
  title: string;
  author: string | null;
  series: string | null;
  seriesNo: number | null;
  totalPages: number | null;
  currentPage: number;
  status: BookStatus;
  hasMovie: boolean;
  startedOn: string;
  finishedOn: string | null;
  rating: number | null;
  tellBest: string | null;
  tellTeam: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  points: number;
  rewardDoneAt: string | null;
  movieDoneAt: string | null;
};
export type ReadingLog = {
  id: string;
  personId: string;
  readerId: string | null;
  bookId: string | null;
  title: string | null;
  readTo: boolean;
  minutes: number;
  onDate: string;
};
export type Checkpoint = { at: number; reward: string };
export type Trail = { id: string; title: string; targetMinutes: number; checkpoints: Checkpoint[]; startsOn: string };
export type FinishReward = "book_date" | "points" | "activity";

export const FINISH_REWARD_LABEL: Record<FinishReward, string> = {
  book_date: "Book date with Mom or Dad",
  points: "Points",
  activity: "Pick the next family night",
};
export const FINISH_REWARD_DETAIL: Record<FinishReward, string> = {
  book_date: "One-on-one trip with Mom or Dad to pick out the next book",
  points: "Points for the prize store, more for longer books",
  activity: "You pick what the family does next family night",
};

/** Points for finishing: 10, plus 1 for every 10 pages, up to 60. Harry Potter 1 (309 pages) is 40. */
export function bookPoints(pages: number | null) {
  return Math.min(60, 10 + Math.floor((pages ?? 0) / 10));
}

/** Little ones (Rome) are read to. Everyone else keeps a shelf. */
export const readToMe = (role: string) => role === "little";
export const READ_TO_GOAL = 1000; // 1,000 books before kindergarten

export const LEVELS = [
  { at: 0, name: "Rookie Reader" },
  { at: 3, name: "Bookworm" },
  { at: 6, name: "Page Turner" },
  { at: 12, name: "Book Boss" },
  { at: 25, name: "Legend" },
] as const;
export function levelFor(shelved: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && shelved >= LEVELS[i + 1].at) i++;
  const next = LEVELS[i + 1] ?? null;
  return { name: LEVELS[i].name, next: next ? { name: next.name, left: next.at - shelved } : null };
}

/** The next book in a few series the kids are likely to read, so "Book 2" comes with its title. */
const SERIES: Record<string, { title: string; pages: number }[]> = {
  "harry potter": [
    { title: "Harry Potter and the Sorcerer's Stone", pages: 309 },
    { title: "Harry Potter and the Chamber of Secrets", pages: 341 },
    { title: "Harry Potter and the Prisoner of Azkaban", pages: 435 },
    { title: "Harry Potter and the Goblet of Fire", pages: 734 },
    { title: "Harry Potter and the Order of the Phoenix", pages: 870 },
    { title: "Harry Potter and the Half-Blood Prince", pages: 652 },
    { title: "Harry Potter and the Deathly Hallows", pages: 759 },
  ],
};
export function seriesLength(series: string | null) {
  return series ? SERIES[series.trim().toLowerCase()]?.length ?? null : null;
}
export function nextInSeries(b: Pick<Book, "series" | "seriesNo">): { title: string | null; pages: number | null; no: number } | null {
  if (!b.series || !b.seriesNo) return null;
  const list = SERIES[b.series.trim().toLowerCase()];
  const no = b.seriesNo + 1;
  if (list && no > list.length) return null;
  const hit = list?.[no - 1];
  return { title: hit?.title ?? null, pages: hit?.pages ?? null, no };
}

/** Where the family is on the trail. */
export function trailProgress(trail: Trail, logs: ReadingLog[]) {
  const counted = logs.filter((l) => l.onDate >= trail.startsOn);
  const minutes = counted.reduce((s, l) => s + l.minutes, 0);
  const byPerson = new Map<string, number>();
  for (const l of counted) {
    const who = l.readTo && l.readerId ? l.readerId : l.personId; // a read-aloud counts for whoever read it
    byPerson.set(who, (byPerson.get(who) ?? 0) + l.minutes);
  }
  const points = [...trail.checkpoints].sort((a, b) => a.at - b.at);
  const reached = points.filter((c) => minutes >= c.at);
  const next = points.find((c) => minutes < c.at) ?? null;
  return { minutes, pct: Math.min(100, (minutes / trail.targetMinutes) * 100), reached, next, done: minutes >= trail.targetMinutes, byPerson };
}

export interface ReadingData {
  books(): Promise<Book[]>;
  logs(since: string): Promise<ReadingLog[]>;
  trail(): Promise<Trail | null>;
  finishReward(): Promise<FinishReward>;
  addBook(b: { personId: string; title: string; author: string | null; series: string | null; seriesNo: number | null; totalPages: number | null; hasMovie: boolean }): Promise<string>;
  updateBook(id: string, patch: Partial<Pick<Book, "currentPage" | "totalPages" | "status" | "finishedOn" | "rating" | "tellBest" | "tellTeam" | "hasMovie" | "title" | "author">>): Promise<void>;
  removeBook(id: string): Promise<void>;
  logReading(l: { personId: string; bookId: string | null; minutes: number }): Promise<void>;
  readAloud(listenerId: string, readerId: string | null, title: string | null, minutes: number): Promise<void>;
  removeLog(id: string): Promise<void>;
  /** Parents only. */
  shelve(id: string, points: number, parentId: string): Promise<void>;
  markReward(id: string, which: "reward" | "movie", done: boolean): Promise<void>;
  saveTrail(t: { title: string; targetMinutes: number; checkpoints: Checkpoint[] }): Promise<void>;
  setFinishReward(r: FinishReward): Promise<void>;
}

// ---------- Demo ----------
type Demo = { books: Book[]; logs: ReadingLog[]; trail: Trail | null; reward: FinishReward };
const g = globalThis as unknown as { __wosRead?: Demo };
const daysAgo = (n: number) => todayISO(new Date(Date.now() - n * 86400000));
const book = (id: string, personId: string, title: string, pages: number, status: BookStatus, extra: Partial<Book> = {}): Book => ({
  id, personId, title, author: null, series: null, seriesNo: null, totalPages: pages, currentPage: status === "reading" ? Math.round(pages / 3) : pages, status,
  hasMovie: false, startedOn: daysAgo(40), finishedOn: status === "reading" ? null : daysAgo(10), rating: null, tellBest: null, tellTeam: null,
  confirmedBy: status === "shelved" ? "dad" : null, confirmedAt: status === "shelved" ? `${daysAgo(10)}T20:00:00Z` : null, points: status === "shelved" ? bookPoints(pages) : 0,
  rewardDoneAt: status === "shelved" ? new Date().toISOString() : null, movieDoneAt: null, ...extra,
});
const demo = (g.__wosRead ??= {
  books: [
    book("b1", "rocky", "Harry Potter and the Sorcerer's Stone", 309, "finished", { author: "J.K. Rowling", series: "Harry Potter", seriesNo: 1, hasMovie: true, startedOn: "2026-11-24", finishedOn: "2026-12-15" }),
    book("b2", "rocky", "Hatchet", 195, "shelved"),
    book("b3", "rocky", "Dog Man", 240, "shelved"),
    book("b4", "goldie", "Magic Tree House: Dinosaurs Before Dark", 68, "shelved", { series: "Magic Tree House", seriesNo: 1 }),
    book("b5", "goldie", "Magic Tree House: The Knight at Dawn", 71, "shelved", { series: "Magic Tree House", seriesNo: 2 }),
    book("b6", "goldie", "Magic Tree House: Mummies in the Morning", 68, "reading", { series: "Magic Tree House", seriesNo: 3, currentPage: 40 }),
    book("b7", "leo", "The Hobbit", 300, "reading", { currentPage: 120 }),
  ],
  logs: [
    { id: "l1", personId: "rocky", readerId: null, bookId: "b1", title: null, readTo: false, minutes: 30, onDate: daysAgo(1) },
    { id: "l2", personId: "goldie", readerId: null, bookId: "b6", title: null, readTo: false, minutes: 15, onDate: daysAgo(1) },
    { id: "l3", personId: "rome", readerId: "mom", bookId: null, title: "Goodnight Moon", readTo: true, minutes: 10, onDate: daysAgo(1) },
    { id: "l4", personId: "rome", readerId: "leo", bookId: null, title: "The Very Hungry Caterpillar", readTo: true, minutes: 10, onDate: daysAgo(0) },
    { id: "l5", personId: "leo", readerId: null, bookId: "b7", title: null, readTo: false, minutes: 25, onDate: daysAgo(0) },
  ],
  trail: { id: "t1", title: "Winter trail", targetMinutes: 3000, startsOn: daysAgo(7), checkpoints: STARTER_CHECKPOINTS() },
  reward: "points",
});
function STARTER_CHECKPOINTS(): Checkpoint[] {
  return [
    { at: 750, reward: "Pizza and game night" },
    { at: 1500, reward: "Sledding and hot cocoa" },
    { at: 2250, reward: "Kids pick Saturday breakfast" },
    { at: 3000, reward: "Family day out, kids plan it" },
  ];
}
export const STARTER_TRAIL = { title: "Winter trail", targetMinutes: 3000, checkpoints: STARTER_CHECKPOINTS() };

const demoData: ReadingData = {
  async books() { return demo.books; },
  async logs(since) { return demo.logs.filter((l) => l.onDate >= since); },
  async trail() { return demo.trail; },
  async finishReward() { return demo.reward; },
  async addBook(b) {
    const id = `b${Date.now()}`;
    demo.books.push(book(id, b.personId, b.title, b.totalPages ?? 0, "reading", { ...b, currentPage: 0, startedOn: todayISO() }));
    return id;
  },
  async updateBook(id, patch) { const b = demo.books.find((x) => x.id === id); if (b) Object.assign(b, patch); },
  async removeBook(id) { demo.books = demo.books.filter((b) => b.id !== id); },
  async logReading(l) { demo.logs.push({ id: `l${Date.now()}`, personId: l.personId, readerId: null, bookId: l.bookId, title: null, readTo: false, minutes: l.minutes, onDate: todayISO() }); },
  async readAloud(listenerId, readerId, title, minutes) { demo.logs.push({ id: `l${Date.now()}`, personId: listenerId, readerId, bookId: null, title, readTo: true, minutes, onDate: todayISO() }); },
  async removeLog(id) { demo.logs = demo.logs.filter((l) => l.id !== id); },
  async shelve(id, points, parentId) {
    const b = demo.books.find((x) => x.id === id);
    if (b) Object.assign(b, { status: "shelved", points, confirmedBy: parentId, confirmedAt: new Date().toISOString(), finishedOn: b.finishedOn ?? todayISO(), currentPage: Math.max(b.currentPage, b.totalPages ?? 0) });
  },
  async markReward(id, which, done) {
    const b = demo.books.find((x) => x.id === id);
    if (b) b[which === "reward" ? "rewardDoneAt" : "movieDoneAt"] = done ? new Date().toISOString() : null;
  },
  async saveTrail(t) { demo.trail = { id: demo.trail?.id ?? "t1", startsOn: demo.trail?.startsOn ?? todayISO(), ...t }; },
  async setFinishReward(r) { demo.reward = r; },
};

// ---------- Supabase ----------
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
async function fam(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  return (await sb.rpc("wos_my_family_id")).data as string;
}
type BookRow = {
  id: string; person_id: string; title: string; author: string | null; series: string | null; series_no: number | null; total_pages: number | null;
  current_page: number; status: BookStatus; has_movie: boolean; started_on: string; finished_on: string | null; rating: number | null;
  tell_best: string | null; tell_team: string | null; confirmed_by: string | null; confirmed_at: string | null; points: number;
  reward_done_at: string | null; movie_done_at: string | null;
};
const toBook = (r: BookRow): Book => ({
  id: r.id, personId: r.person_id, title: r.title, author: r.author, series: r.series, seriesNo: r.series_no, totalPages: r.total_pages,
  currentPage: r.current_page, status: r.status, hasMovie: r.has_movie, startedOn: r.started_on, finishedOn: r.finished_on, rating: r.rating,
  tellBest: r.tell_best, tellTeam: r.tell_team, confirmedBy: r.confirmed_by, confirmedAt: r.confirmed_at, points: r.points,
  rewardDoneAt: r.reward_done_at, movieDoneAt: r.movie_done_at,
});
const PATCH_COL: Record<string, string> = {
  currentPage: "current_page", totalPages: "total_pages", status: "status", finishedOn: "finished_on", rating: "rating",
  tellBest: "tell_best", tellTeam: "tell_team", hasMovie: "has_movie", title: "title", author: "author",
};

const supaData: ReadingData = {
  async books() {
    const sb = await supabaseServer();
    const rows = (check(await sb.from("wos_books").select("*").order("finished_on", { ascending: true, nullsFirst: false }).order("created_at")) ?? []) as BookRow[];
    return rows.map(toBook);
  },
  async logs(since) {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_reading_logs").select("id, person_id, reader_id, book_id, title, read_to, minutes, on_date").gte("on_date", since).order("created_at")) ?? [];
    return rows.map((r) => ({ id: r.id, personId: r.person_id, readerId: r.reader_id, bookId: r.book_id, title: r.title, readTo: r.read_to, minutes: r.minutes, onDate: r.on_date }));
  },
  async trail() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_reading_trails").select("id, title, target_minutes, checkpoints, starts_on").eq("active", true).order("created_at", { ascending: false }).limit(1)) ?? [];
    const r = rows[0];
    return r ? { id: r.id, title: r.title, targetMinutes: r.target_minutes, checkpoints: (r.checkpoints ?? []) as Checkpoint[], startsOn: r.starts_on } : null;
  },
  async finishReward() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_reading_prefs").select("finish_reward").limit(1)) ?? [];
    return (rows[0]?.finish_reward as FinishReward | undefined) ?? "points";
  },
  async addBook(b) {
    const sb = await supabaseServer();
    const row = check(await sb.from("wos_books").insert({
      family_id: await fam(sb), person_id: b.personId, title: b.title, author: b.author, series: b.series, series_no: b.seriesNo, total_pages: b.totalPages, has_movie: b.hasMovie,
    }).select("id").single());
    return (row as { id: string }).id;
  },
  async updateBook(id, patch) {
    const sb = await supabaseServer();
    const row: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) if (PATCH_COL[k]) row[PATCH_COL[k]] = v;
    check(await sb.from("wos_books").update(row).eq("id", id));
  },
  async removeBook(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_books").delete().eq("id", id));
  },
  async logReading(l) {
    const sb = await supabaseServer();
    check(await sb.from("wos_reading_logs").insert({ family_id: await fam(sb), person_id: l.personId, book_id: l.bookId, minutes: l.minutes, on_date: todayISO() }));
  },
  async readAloud(listenerId, readerId, title, minutes) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_log_read_aloud", { p_listener: listenerId, p_reader: readerId, p_title: title ?? "", p_minutes: minutes }));
  },
  async removeLog(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_reading_logs").delete().eq("id", id));
  },
  async shelve(id, points) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_shelve_book", { p_book: id, p_points: points }));
  },
  async markReward(id, which, done) {
    const sb = await supabaseServer();
    check(await sb.from("wos_books").update({ [which === "reward" ? "reward_done_at" : "movie_done_at"]: done ? new Date().toISOString() : null }).eq("id", id));
  },
  async saveTrail(t) {
    const sb = await supabaseServer();
    const current = await supaData.trail();
    if (current) {
      check(await sb.from("wos_reading_trails").update({ title: t.title, target_minutes: t.targetMinutes, checkpoints: t.checkpoints }).eq("id", current.id));
    } else {
      check(await sb.from("wos_reading_trails").insert({ family_id: await fam(sb), title: t.title, target_minutes: t.targetMinutes, checkpoints: t.checkpoints }));
    }
  },
  async setFinishReward(r) {
    const sb = await supabaseServer();
    check(await sb.from("wos_reading_prefs").upsert({ family_id: await fam(sb), finish_reward: r }, { onConflict: "family_id" }));
  },
};

// Until the reading tables exist, reads come back empty instead of breaking pages.
const missing = (e: unknown) => ["42P01", "42703", "PGRST200", "PGRST202", "PGRST204", "PGRST205", "42883"].includes((e as { code?: string })?.code ?? "");
async function soft<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch (e) { if (missing(e)) return fallback; throw e; }
}
const safeData: ReadingData = {
  ...supaData,
  books: () => soft(() => supaData.books(), []),
  logs: (s) => soft(() => supaData.logs(s), []),
  trail: () => soft(() => supaData.trail(), null),
  finishReward: () => soft(() => supaData.finishReward(), "points" as FinishReward),
};

export const reading: ReadingData = hasSupabase ? safeData : demoData;

/** The Denver date n days ago. */
export const daysAgoISO = (n: number) => todayISO(new Date(Date.now() - n * 86400000));

/** Jan 1 of this year in Denver: shelves and read-aloud counts are per year. */
export const yearStart = () => `${todayISO().slice(0, 4)}-01-01`;
/** Everything a reading screen needs, in one parallel round. */
export async function loadReading(since = "2000-01-01") {
  const [books, logs, trail, finishReward] = await Promise.all([reading.books(), reading.logs(since), reading.trail(), reading.finishReward()]);
  return { books, logs, trail, finishReward };
}
