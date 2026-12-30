import "server-only";
import { addBook, countBook, finishBook, nextTower, notYet, rewardGiven, saveMarks } from "@/app/read/actions";
import { loadReading, readToMe, type Book } from "@/lib/reading";
import type { Person } from "@/lib/types";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/** Reading: finished books, and the family tower they build. */

function person(ctx: ToolContext, input: Record<string, unknown>): Person {
  const ref = read.str(input, "person", 40);
  if (!ref) return ctx.speaker;
  const p = findPerson(ctx.people, ref);
  if (!p) throw new ToolInputError(`No one named "${ref}".`);
  if (p.id !== ctx.speaker.id && ctx.speaker.role !== "parent") throw new ToolInputError("You can only do that for yourself.");
  return p;
}
const personProp = { person: { type: "string", description: "First name. Leave out for yourself." } };
const pagesProp = { type: "integer", minimum: 1, maximum: 5000, description: "How many pages the book has" };

/** Match a book by title words among this person's books. */
function findBook(books: Book[], personId: string, ref: string | null, status: Book["status"]) {
  const mine = books.filter((b) => b.personId === personId && b.status === status);
  if (!ref) return mine.length === 1 ? mine[0] : null;
  const k = ref.toLowerCase();
  return mine.find((b) => b.title.toLowerCase() === k) ?? mine.find((b) => b.title.toLowerCase().includes(k)) ?? null;
}
const nf = (n: number) => n.toLocaleString("en-US");
const added = (ctx: ToolContext) => (ctx.speaker.role === "parent" ? "It's on the tower." : "Mom and Dad got a note. It goes on the tower when one of them says yes.");

const getReading: AgentTool = {
  name: "get_reading",
  status: "Checking the book tower",
  pillar: "mind",
  description: "Everyone's books: finished ones with page counts, what they're reading now, books waiting for a parent's yes, and the family book tower with its rewards.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx) {
    const { books, progress } = await loadReading();
    const lines: string[] = [];
    for (const p of ctx.people.filter((x) => x.role !== "kitchen" && x.role !== "guest")) {
      const mine = books.filter((b) => b.personId === p.id);
      if (!mine.length && p.role === "parent") continue;
      const list = (s: Book["status"]) => mine.filter((b) => b.status === s).map((b) => `${b.title}${b.pages ? ` (${b.pages} pages)` : ""}`).join("; ");
      lines.push(`${p.displayName}${readToMe(p.role) ? " (read to)" : ""}: ${mine.filter((b) => b.status === "shelved").length} finished${list("shelved") ? `: ${list("shelved")}` : ""}.`);
      if (list("reading")) lines.push(`  Reading: ${list("reading")}`);
      if (list("finished")) lines.push(`  Finished, waiting for a parent's yes: ${list("finished")}`);
    }
    lines.push(`Family book tower: ${nf(progress.pages)} pages from ${progress.books.length} books. Rewards: ${progress.marks.map((m) => `${nf(m.at)} pages ${m.reward}${progress.pages >= m.at ? (m.given ? " (given)" : " (earned, not given yet)") : ""}`).join(", ")}.`);
    return { content: lines.join("\n") };
  },
};

const startBookTool: AgentTool = {
  name: "start_book",
  status: "Adding a book",
  pillar: "mind",
  description: "Add a book someone is reading now, with its page count.",
  input_schema: { type: "object", properties: { ...personProp, title: { type: "string" }, pages: pagesProp }, required: ["title", "pages"], additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    const title = read.str(input, "title", 120);
    if (!title) throw new ToolInputError("What's the book called?");
    await addBook(p.id, { title, pages: read.num(input, "pages"), finished: false });
    return { content: `Added ${title} to what ${p.displayName} is reading.`, summary: `${p.displayName} started ${title}` };
  },
};

const finishBookTool: AgentTool = {
  name: "finish_book",
  status: "Finishing a book",
  pillar: "mind",
  description: "Someone finished a book. Works for a book on their list, or a new one if you give its pages. From a kid it waits for a parent's yes; from a parent it goes straight on the family tower. For a little one, this is a book someone read to them.",
  input_schema: { type: "object", properties: { ...personProp, book: { type: "string", description: "The book's title" }, pages: { ...pagesProp, description: "Page count. Needed when the book isn't on their list." } }, required: ["book"], additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    const title = read.str(input, "book", 120);
    if (!title) throw new ToolInputError("Which book?");
    const pages = read.num(input, "pages");
    const { books } = await loadReading();
    const waiting = findBook(books, p.id, title, "finished");
    if (waiting) throw new ToolInputError(`${waiting.title} is already finished and waiting for a parent's yes.`);
    const b = findBook(books, p.id, title, "reading");
    if (b) await finishBook(b.id, pages);
    else if (pages) await addBook(p.id, { title, pages, finished: true });
    else throw new ToolInputError(`"${title}" isn't on ${p.displayName}'s list. How many pages does it have?`);
    return { content: `${p.displayName} finished ${b?.title ?? title}. ${added(ctx)}`, summary: `${p.displayName} finished ${b?.title ?? title}` };
  },
};

const countTool: AgentTool = {
  name: "count_book",
  status: "Counting a book",
  pillar: "mind",
  description: "Parents: say yes to a kid's finished book so it goes on the family tower, or not yet, which puts it back on their reading list. Can fix the page count.",
  input_schema: { type: "object", properties: { person: { type: "string" }, book: { type: "string" }, yes: { type: "boolean", description: "Default true" }, pages: pagesProp }, required: ["person"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    const { books } = await loadReading();
    const b = findBook(books, p.id, read.str(input, "book", 120), "finished");
    if (!b) throw new ToolInputError(`No finished book like that is waiting for ${p.displayName}. Call get_reading.`);
    if (read.bool(input, "yes") === false) {
      await notYet(b.id);
      return { content: `${b.title} is back on ${p.displayName}'s reading list.`, summary: `Not yet: ${b.title} for ${p.displayName}` };
    }
    await countBook(b.id, read.num(input, "pages"));
    const { progress } = await loadReading();
    return { content: `Counted ${b.title} for ${p.displayName}. The tower is at ${nf(progress.pages)} pages.`, summary: `Counted ${b.title} for ${p.displayName}` };
  },
};

const rewardsTool: AgentTool = {
  name: "set_tower_rewards",
  status: "Setting the tower rewards",
  pillar: "mind",
  description: "Parents: set the family rewards up the book tower. This replaces the whole list, so read the current one with get_reading first.",
  input_schema: {
    type: "object",
    properties: { rewards: { type: "array", minItems: 1, maxItems: 8, items: { type: "object", properties: { at_pages: { type: "integer", minimum: 1 }, reward: { type: "string" } }, required: ["at_pages", "reward"] } } },
    required: ["rewards"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(_ctx, input) {
    const list = Array.isArray(input.rewards) ? (input.rewards as { at_pages?: unknown; reward?: unknown }[]) : [];
    await saveMarks(list.map((r) => ({ at: Number(r.at_pages) || 0, reward: String(r.reward ?? "") })));
    return { content: "Tower rewards saved.", summary: "Changed the book tower rewards" };
  },
};

const givenTool: AgentTool = {
  name: "mark_tower_reward",
  status: "Checking off the reward",
  pillar: "mind",
  description: "Parents: mark a book tower reward the family earned as given, or not given yet.",
  input_schema: { type: "object", properties: { at_pages: { type: "integer" }, given: { type: "boolean", description: "Default true" } }, required: ["at_pages"], additionalProperties: false },
  access: { parent: "direct" },
  async run(_ctx, input) {
    const at = read.num(input, "at_pages");
    const { progress } = await loadReading();
    const m = progress.marks.find((x) => x.at === at);
    if (!m) throw new ToolInputError("No reward at that mark. Call get_reading.");
    if (progress.pages < m.at) throw new ToolInputError(`The tower hasn't reached ${nf(m.at)} pages yet.`);
    const given = read.bool(input, "given") ?? true;
    await rewardGiven(m.at, given);
    return { content: `${m.reward} marked ${given ? "given" : "not given"}.`, summary: `${m.reward} ${given ? "given" : "not given yet"}` };
  },
};

const nextTowerTool: AgentTool = {
  name: "start_next_tower",
  status: "Starting the next tower",
  pillar: "mind",
  description: "Parents: once the family book tower is full, start a new one at zero pages with the same rewards. Finished books stay on everyone's list. Can't be undone. The parent taps Confirm first.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "confirm" },
  async preview() {
    await fullTower();
    return "Start the next book tower at zero pages";
  },
  async run() {
    await fullTower();
    await nextTower();
    return { content: "Started the next book tower at zero pages.", summary: "Started the next book tower" };
  },
};
async function fullTower() {
  const { progress } = await loadReading();
  if (!progress.full) throw new ToolInputError(`This tower isn't finished yet: ${nf(progress.pages)} pages so far.`);
}

export const readingTools: AgentTool[] = [getReading, startBookTool, finishBookTool, countTool, rewardsTool, givenTool, nextTowerTool];
