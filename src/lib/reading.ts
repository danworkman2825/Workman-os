import "server-only";
import { todayISO } from "./dates";
import { hasSupabase, supabaseServer } from "./supabase";

/**
 * Reading is about finished books. A kid adds a book with its page count and says when it's finished.
 * A parent says yes, and it goes on the one family tower, as thick as its pages. The whole family earns
 * a reward each time the tower reaches a mark.
 */

/** reading: on their list. finished: waiting for a parent's yes. shelved: counted, on the tower. */
export type BookStatus = "reading" | "finished" | "shelved";
export type Book = {
  id: string;
  personId: string;
  title: string;
  pages: number | null;
  status: BookStatus;
  finishedOn: string | null;
  countedAt: string | null;
};
export type Mark = { at: number; reward: string; given: boolean };
export type Tower = { id: string | null; startedAt: string; marks: Mark[] };

export const MAX_PAGES = 5000;
export const MAX_MARKS = 8;

export const STARTER_MARKS: Mark[] = [
  { at: 1000, reward: "Donut run", given: false },
  { at: 2000, reward: "Pizza and game night", given: false },
  { at: 3500, reward: "Bowling", given: false },
  { at: 5000, reward: "Family day out, kids plan it", given: false },
];
const FIRST_TOWER: Tower = { id: null, startedAt: "2026-12-01T07:00:00Z", marks: STARTER_MARKS };

/** Little ones are read to, so their screens say "we read it". */
export const readToMe = (role: string) => role === "little";

export function towerProgress(tower: Tower, books: Book[]) {
  const start = Date.parse(tower.startedAt);
  const on = books
    .filter((b) => b.status === "shelved" && b.countedAt && Date.parse(b.countedAt) >= start)
    .sort((a, b) => Date.parse(a.countedAt!) - Date.parse(b.countedAt!));
  const pages = on.reduce((s, b) => s + (b.pages ?? 0), 0);
  const marks = [...tower.marks].sort((a, b) => a.at - b.at);
  const next = marks.find((m) => pages < m.at) ?? null;
  return {
    books: on,
    pages,
    marks,
    next,
    left: next ? next.at - pages : 0,
    /** Reached, but the family hasn't had the reward yet. */
    owed: marks.filter((m) => pages >= m.at && !m.given),
    full: marks.length > 0 && !next,
  };
}
export type TowerProgress = ReturnType<typeof towerProgress>;

export interface ReadingData {
  books(): Promise<Book[]>;
  tower(): Promise<Tower>;
  addBook(b: { personId: string; title: string; pages: number | null; finished: boolean }): Promise<string>;
  updateBook(id: string, patch: Partial<Pick<Book, "title" | "pages" | "status" | "finishedOn">>): Promise<void>;
  removeBook(id: string): Promise<void>;
  /** Parents only, like everything below. */
  countBook(id: string): Promise<void>;
  saveMarks(marks: Mark[]): Promise<void>;
  nextTower(): Promise<void>;
}

// ---------- Demo ----------
type Demo = { books: Book[]; tower: Tower };
const g = globalThis as unknown as { __wosBooks?: Demo };
const ago = (days: number) => new Date(Date.now() - days * 86400000);
const sample = (id: string, personId: string, title: string, pages: number, days: number | null, status: BookStatus = "shelved"): Book => ({
  id, personId, title, pages, status,
  finishedOn: days === null ? null : todayISO(ago(days)),
  countedAt: status === "shelved" && days !== null ? ago(days).toISOString() : null,
});
const demo = (g.__wosBooks ??= {
  books: [
    sample("b1", "rocky", "Harry Potter and the Sorcerer's Stone", 309, 24),
    sample("b2", "leo", "The Giver", 240, 21),
    sample("b3", "goldie", "Dinosaurs Before Dark", 68, 20),
    sample("b4", "rocky", "Hatchet", 195, 17),
    sample("b5", "rome", "Dragons Love Tacos", 40, 16),
    sample("b6", "goldie", "The Knight at Dawn", 71, 14),
    sample("b7", "leo", "The Hunger Games", 374, 11),
    sample("b8", "rocky", "Stone Fox", 96, 10),
    sample("b9", "goldie", "Mercy Watson to the Rescue", 73, 9),
    sample("b10", "leo", "The Hobbit", 310, null, "reading"),
    sample("b11", "goldie", "Charlotte's Web", 184, null, "reading"),
  ],
  tower: { id: "t1", startedAt: ago(30).toISOString(), marks: STARTER_MARKS.map((m) => ({ ...m, given: m.at === 1000 })) },
});

const demoData: ReadingData = {
  async books() { return demo.books; },
  async tower() { return demo.tower; },
  async addBook(b) {
    const id = `b${Date.now()}`;
    demo.books = [...demo.books, { id, personId: b.personId, title: b.title, pages: b.pages, status: b.finished ? "finished" : "reading", finishedOn: b.finished ? todayISO() : null, countedAt: null }];
    return id;
  },
  async updateBook(id, patch) { demo.books = demo.books.map((b) => (b.id === id ? { ...b, ...patch } : b)); },
  async removeBook(id) { demo.books = demo.books.filter((b) => b.id !== id); },
  async countBook(id) {
    demo.books = demo.books.map((b) => (b.id === id ? { ...b, status: "shelved", finishedOn: b.finishedOn ?? todayISO(), countedAt: new Date().toISOString() } : b));
  },
  async saveMarks(marks) { demo.tower = { ...demo.tower, marks }; },
  async nextTower() { demo.tower = { id: `t${Date.now()}`, startedAt: new Date().toISOString(), marks: demo.tower.marks.map((m) => ({ ...m, given: false })) }; },
};

// ---------- Supabase ----------
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
async function fam(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  return (await sb.rpc("wos_my_family_id")).data as string;
}
// Until a table exists, reads come back empty instead of breaking pages.
const missing = (e: unknown) => ["42P01", "42703", "PGRST200", "PGRST204", "PGRST205"].includes((e as { code?: string })?.code ?? "");
async function soft<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch (e) { if (missing(e)) return fallback; throw e; }
}

const supaData: ReadingData = {
  books: () =>
    soft(async () => {
      const sb = await supabaseServer();
      const rows = check(await sb.from("wos_books").select("id, person_id, title, total_pages, status, finished_on, confirmed_at").order("created_at")) ?? [];
      return rows.map((r) => ({ id: r.id, personId: r.person_id, title: r.title, pages: r.total_pages, status: r.status as BookStatus, finishedOn: r.finished_on, countedAt: r.confirmed_at }));
    }, []),
  tower: () =>
    soft(async () => {
      const sb = await supabaseServer();
      const r = check(await sb.from("wos_book_towers").select("id, started_at, marks").eq("active", true).limit(1).maybeSingle());
      return r ? { id: r.id, startedAt: r.started_at, marks: (r.marks ?? []) as Mark[] } : FIRST_TOWER;
    }, FIRST_TOWER),
  async addBook(b) {
    const sb = await supabaseServer();
    const row = check(await sb.from("wos_books").insert({
      family_id: await fam(sb), person_id: b.personId, title: b.title, total_pages: b.pages,
      status: b.finished ? "finished" : "reading", finished_on: b.finished ? todayISO() : null,
    }).select("id").single());
    return (row as { id: string }).id;
  },
  async updateBook(id, patch) {
    const sb = await supabaseServer();
    const row: Record<string, unknown> = {};
    if ("title" in patch) row.title = patch.title;
    if ("pages" in patch) row.total_pages = patch.pages;
    if ("status" in patch) row.status = patch.status;
    if ("finishedOn" in patch) row.finished_on = patch.finishedOn;
    check(await sb.from("wos_books").update(row).eq("id", id));
  },
  async removeBook(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_books").delete().eq("id", id));
  },
  async countBook(id) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_shelve_book", { p_book: id, p_points: 0 }));
  },
  async saveMarks(marks) {
    const sb = await supabaseServer();
    const t = await supaData.tower();
    if (t.id) check(await sb.from("wos_book_towers").update({ marks }).eq("id", t.id));
    else check(await sb.from("wos_book_towers").insert({ family_id: await fam(sb), started_at: t.startedAt, marks }));
  },
  async nextTower() {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_next_book_tower"));
  },
};

export const reading: ReadingData = hasSupabase ? supaData : demoData;

/** Everything a reading screen needs, in one parallel round. */
export async function loadReading() {
  const [books, tower] = await Promise.all([reading.books(), reading.tower()]);
  return { books, tower, progress: towerProgress(tower, books) };
}
export type Reading = Awaited<ReturnType<typeof loadReading>>;
