"use server";

import { revalidatePath } from "next/cache";
import { canActFor, currentParent } from "@/lib/acting";
import { notify } from "@/lib/push";
import { bookPoints, FINISH_REWARD_LABEL, reading, type Checkpoint, type FinishReward } from "@/lib/reading";
import { store } from "@/lib/store";

const clean = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const done = () => revalidatePath("/", "layout");

async function bookFor(id: string) {
  const b = (await reading.books()).find((x) => x.id === id);
  if (!b) throw new Error("That book isn't on a shelf.");
  if (!(await canActFor(b.personId))) throw new Error("Enter your PIN first.");
  return b;
}
const parentsOf = async () => (await store.people()).filter((p) => p.role === "parent").map((p) => p.id);
const nameOf = async (id: string) => (await store.people()).find((p) => p.id === id)?.displayName ?? "Someone";

export async function startBook(personId: string, input: { title: string; author?: string; pages?: number | string | null; series?: string; seriesNo?: number | string | null; hasMovie?: boolean }) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  const title = clean(input.title, 120);
  if (!title) throw new Error("What's the book called?");
  const id = await reading.addBook({
    personId,
    title,
    author: clean(input.author, 80) || null,
    series: clean(input.series, 60) || null,
    seriesNo: int(input.seriesNo, 1, 99),
    totalPages: int(input.pages, 1, 5000),
    hasMovie: Boolean(input.hasMovie),
  });
  done();
  return id;
}

/** Reading at home: minutes (they move the family trail) and the page they got to. */
export async function logReading(personId: string, bookId: string | null, minutes: number, page?: number | null) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  const m = int(minutes, 1, 300);
  if (!m) throw new Error("How many minutes?");
  if (bookId) {
    const b = await bookFor(bookId);
    if (b.personId !== personId) throw new Error("That's someone else's book.");
    const p = page == null || page === ("" as unknown) ? null : int(page, 0, 5000);
    if (p != null && b.status === "reading") await reading.updateBook(b.id, { currentPage: b.totalPages ? Math.min(p, b.totalPages) : p });
  }
  await reading.logReading({ personId, bookId, minutes: m });
  done();
}

export async function setPage(bookId: string, page: number) {
  const b = await bookFor(bookId);
  const p = int(page, 0, 5000);
  if (p == null || b.status !== "reading") return;
  await reading.updateBook(b.id, { currentPage: b.totalPages ? Math.min(p, b.totalPages) : p });
  done();
}

/** "I finished it": the tell-back, then it waits for Mom or Dad to shelve it. */
export async function finishBook(bookId: string, tell: { best: string; team: string; rating: number; hasMovie?: boolean }) {
  const b = await bookFor(bookId);
  if (b.status === "shelved") return;
  const best = clean(tell.best, 400);
  const team = clean(tell.team, 80);
  const rating = int(tell.rating, 1, 5);
  if (!best || !team || !rating) throw new Error("Answer all three to put it on your shelf.");
  await reading.updateBook(b.id, {
    status: "finished",
    finishedOn: b.finishedOn ?? new Date().toLocaleDateString("en-CA", { timeZone: "America/Denver" }),
    currentPage: Math.max(b.currentPage, b.totalPages ?? 0),
    tellBest: best,
    tellTeam: team,
    rating,
    ...(tell.hasMovie === undefined ? {} : { hasMovie: tell.hasMovie }),
  });
  const kid = await nameOf(b.personId);
  await notify(await parentsOf(), { title: `${kid} finished ${b.title}`, body: `"${best.slice(0, 90)}" Read the rest and shelve it.`, url: "/parents/manage#books" });
  done();
}

export async function removeBook(bookId: string) {
  const b = await bookFor(bookId);
  if (b.status === "shelved" && !(await currentParent())) throw new Error("Ask Mom or Dad to take it off the shelf.");
  await reading.removeBook(b.id);
  done();
}

/** Someone read to Rome. Leo or a big kid who reads to him earns 2 points. */
export async function readAloud(listenerId: string, readerId: string | null, title: string, minutes = 10) {
  const reader = readerId ? (await store.people()).find((p) => p.id === readerId) : null;
  if (readerId && !reader) throw new Error("Who read?");
  // A big kid earns points for reading to Rome, so it takes their PIN (or a parent). Grown-ups just log it.
  const earns = reader && (reader.role === "teen" || reader.role === "kid");
  const ok = earns ? (await canActFor(reader.id)) || Boolean(await currentParent()) : (await canActFor(listenerId)) || Boolean(await currentParent());
  if (!ok) throw new Error(earns ? `${reader.displayName}, enter your PIN first.` : "Enter your PIN first.");
  const m = int(minutes, 1, 300) ?? 10;
  await reading.readAloud(listenerId, readerId, clean(title, 120) || null, m);
  done();
}

export async function removeLog(id: string) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await reading.removeLog(id);
  done();
}

// ---------- Parents ----------
export async function shelveBook(bookId: string) {
  const parent = await currentParent();
  if (!parent) throw new Error("Parents only.");
  const b = (await reading.books()).find((x) => x.id === bookId);
  if (!b || b.status === "shelved") return;
  const pts = bookPoints(b.totalPages);
  await reading.shelve(b.id, pts, parent.id);
  const reward = await reading.finishReward();
  const extra = [reward !== "points" ? FINISH_REWARD_LABEL[reward] : null, b.hasMovie ? "the movie" : null].filter(Boolean).join(" and ");
  await notify([b.personId], { title: `${b.title} is on your shelf`, body: `+${pts} points${extra ? `. You earned ${extra}.` : "."}`, url: `/read/${(await store.people()).find((p) => p.id === b.personId)?.slug ?? ""}` });
  done();
}

/** "Tell me more": a nudge to the kid instead of shelving it yet. */
export async function askMore(bookId: string) {
  const parent = await currentParent();
  if (!parent) throw new Error("Parents only.");
  const b = (await reading.books()).find((x) => x.id === bookId);
  if (!b) return;
  await notify([b.personId], { title: `${parent.displayName} wants to hear about ${b.title}`, body: "Find them and tell them your favorite part.", url: "/" });
}

export async function markReward(bookId: string, which: "reward" | "movie", isDone: boolean) {
  if (!(await currentParent())) throw new Error("Parents only.");
  await reading.markReward(bookId, which, isDone);
  done();
}

export async function saveTrail(input: { title: string; target: number | string; checkpoints: string }) {
  if (!(await currentParent())) throw new Error("Parents only.");
  const title = clean(input.title, 60) || "Family trail";
  const target = int(input.target, 60, 100000);
  if (!target) throw new Error("Set the trail length in minutes (60 or more).");
  // One checkpoint per line: "750 Pizza night"
  const checkpoints: Checkpoint[] = input.checkpoints
    .split("\n")
    .map((line) => line.trim().match(/^([\d,]+)\s*(?:min(?:utes)?)?\s*[-:·]?\s*(.+)$/i))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .map((m) => ({ at: Number(m[1].replace(/,/g, "")), reward: m[2].trim().slice(0, 60) }))
    .filter((c) => c.at > 0 && c.at <= target && c.reward)
    .sort((a, b) => a.at - b.at)
    .slice(0, 8);
  await reading.saveTrail({ title, targetMinutes: target, checkpoints });
  done();
}

export async function setFinishReward(r: FinishReward) {
  if (!(await currentParent())) throw new Error("Parents only.");
  if (!["book_date", "points", "activity"].includes(r)) return;
  await reading.setFinishReward(r);
  done();
}
