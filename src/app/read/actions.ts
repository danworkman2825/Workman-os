"use server";

import { revalidatePath } from "next/cache";
import { canActFor, currentParent } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { notify } from "@/lib/push";
import { loadReading, MAX_MARKS, MAX_PAGES, reading, type Mark } from "@/lib/reading";
import { store } from "@/lib/store";

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const done = () => revalidatePath("/", "layout");
const NEED_PAGES = "How many pages? The last page number is close enough.";

async function find(id: string) {
  const b = (await reading.books()).find((x) => x.id === id);
  if (!b) throw new Error("That book isn't on the list anymore.");
  return b;
}
async function mine(id: string) {
  const b = await find(id);
  if (!(await canActFor(b.personId))) throw new Error("That's someone else's book.");
  return b;
}
async function parentsOnly() {
  const p = await currentParent();
  if (!p) throw new Error("Parents only.");
  return p;
}

/** A parent finishing it on their own phone is already a yes. Anyone else waits for one. */
async function finished(id: string, personId: string, title: string, pages: number) {
  if (await currentParent()) return count(id, personId, title, pages);
  const people = await store.people();
  const who = people.find((p) => p.id === personId)?.displayName ?? "Someone";
  await notify(people.filter((p) => p.role === "parent").map((p) => p.id), { title: `${who} finished ${title}`, body: `${pages} pages. Say yes to put it on the tower.`, url: "/parents" });
}

async function count(id: string, personId: string, title: string, pages: number) {
  const before = (await loadReading()).progress.pages;
  await reading.countBook(id);
  const { progress } = await loadReading();
  const hit = progress.marks.find((m) => m.at > before && m.at <= progress.pages);
  await notify([personId], {
    title: `${title} is on the tower`,
    body: hit ? `+${pages} pages, and the family earned: ${hit.reward}!` : `+${pages} pages.${progress.next ? ` ${progress.left.toLocaleString("en-US")} to go to ${progress.next.reward}.` : ""}`,
    url: "/read",
  });
}

export async function addBook(personId: string, input: { title: string; pages: string | number | null; finished: boolean }) {
  if (!(await canActFor(personId))) throw new Error("That's someone else's page.");
  const title = clean(input.title, 120);
  if (!title) throw new Error("What's the book called?");
  const pages = int(input.pages, 1, MAX_PAGES);
  if (!pages) throw new Error(NEED_PAGES);
  const id = await reading.addBook({ personId, title, pages, finished: input.finished });
  if (input.finished) await finished(id, personId, title, pages);
  done();
  return id;
}

export async function finishBook(bookId: string, pagesIn?: string | number | null) {
  const b = await mine(bookId);
  if (b.status !== "reading") return;
  const pages = int(pagesIn, 1, MAX_PAGES) ?? b.pages;
  if (!pages) throw new Error(NEED_PAGES);
  await reading.updateBook(b.id, { status: "finished", finishedOn: todayISO(), pages });
  await finished(b.id, b.personId, b.title, pages);
  done();
}

export async function removeBook(bookId: string) {
  const b = await mine(bookId);
  if (b.status !== "reading" && !(await currentParent())) throw new Error("Ask Mom or Dad to take it off.");
  await reading.removeBook(b.id);
  done();
}

// ---------- Parents ----------
/** "Yes, count it", with the page count fixed first if it was off. */
export async function countBook(bookId: string, pagesIn?: string | number | null) {
  await parentsOnly();
  const b = await find(bookId);
  if (b.status === "shelved") return;
  const pages = int(pagesIn, 1, MAX_PAGES) ?? b.pages;
  if (!pages) throw new Error(NEED_PAGES);
  if (pages !== b.pages) await reading.updateBook(b.id, { pages });
  await count(b.id, b.personId, b.title, pages);
  done();
}

/** Not finished after all, or counted by mistake: back on their reading list. */
export async function notYet(bookId: string) {
  await parentsOnly();
  const b = await find(bookId);
  if (b.status === "reading") return;
  await reading.updateBook(b.id, { status: "reading", finishedOn: null });
  done();
}

/** The rewards up the tower. One that was already given stays given while its mark or its name is the same. */
export async function saveMarks(input: { at: string | number; reward: string }[]) {
  await parentsOnly();
  const old = (await reading.tower()).marks;
  const marks: Mark[] = [];
  for (const m of input.slice(0, MAX_MARKS)) {
    const reward = clean(m.reward, 60);
    const at = int(m.at, 1, 100000);
    if (!reward && !m.at) continue;
    if (!reward || !at) throw new Error("Each reward needs pages and a name.");
    if (marks.some((x) => x.at === at)) throw new Error(`Two rewards are at ${at.toLocaleString("en-US")} pages. Move one.`);
    marks.push({ at, reward, given: old.some((o) => o.given && (o.at === at || o.reward === reward)) });
  }
  if (!marks.length) throw new Error("Add at least one reward.");
  await reading.saveMarks(marks.sort((a, b) => a.at - b.at));
  done();
}

export async function rewardGiven(at: number, given = true) {
  await parentsOnly();
  const { marks } = await reading.tower();
  await reading.saveMarks(marks.map((m) => (m.at === at ? { ...m, given } : m)));
  done();
}

export async function nextTower() {
  await parentsOnly();
  if (!(await loadReading()).progress.full) throw new Error("This tower isn't finished yet.");
  await reading.nextTower();
  done();
}
