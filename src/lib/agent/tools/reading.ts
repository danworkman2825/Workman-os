import "server-only";
import { finishBook, logReading, readAloud, saveTrail, shelveBook, startBook } from "@/app/read/actions";
import { todayISO } from "@/lib/dates";
import { bookPoints, FINISH_REWARD_LABEL, levelFor, loadReading, READ_TO_GOAL, readToMe, trailProgress, type Book } from "@/lib/reading";
import type { Person } from "@/lib/types";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/** Reading: the Shelf, reading at home, read-alouds to Rome, and the family trail. */

function person(ctx: ToolContext, input: Record<string, unknown>, key = "person"): Person {
  const ref = read.str(input, key, 40);
  if (!ref) return ctx.speaker;
  const p = findPerson(ctx.people, ref);
  if (!p) throw new ToolInputError(`No one named "${ref}".`);
  if (p.id !== ctx.speaker.id && ctx.speaker.role !== "parent") throw new ToolInputError("You can only do that for yourself.");
  return p;
}
const personProp = { person: { type: "string", description: "First name. Leave out for yourself." } };

/** Match a book by title words among this person's books. */
function findBook(books: Book[], personId: string, ref: string | null, statuses: Book["status"][]) {
  const mine = books.filter((b) => b.personId === personId && statuses.includes(b.status));
  if (!ref) return mine.length === 1 ? mine[0] : null;
  const k = ref.toLowerCase();
  return mine.find((b) => b.id === ref) ?? mine.find((b) => b.title.toLowerCase() === k) ?? mine.find((b) => b.title.toLowerCase().includes(k)) ?? null;
}

const getReading: AgentTool = {
  name: "get_reading",
  status: "Checking the bookshelves",
  pillar: "mind",
  description:
    "Everyone's reading: each person's shelf (finished books), the book they're reading now with page, books finished and waiting for a parent to shelve (with the kid's tell-back answers), read-alouds to the little ones (toward 1,000 books before kindergarten), minutes read at home, and the family trail with its rewards.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx) {
    const { books, logs, trail, finishReward } = await loadReading();
    const lines: string[] = [];
    const year = `${todayISO().slice(0, 4)}-01-01`;
    for (const p of ctx.people.filter((x) => x.role !== "kitchen" && x.role !== "guest")) {
      if (readToMe(p.role)) {
        const n = logs.filter((l) => l.personId === p.id && l.readTo).length;
        lines.push(`${p.displayName} (read to): ${n} of ${READ_TO_GOAL} books before kindergarten.`);
        continue;
      }
      const mine = books.filter((b) => b.personId === p.id);
      if (!mine.length && p.role === "parent") continue;
      const shelved = mine.filter((b) => b.status === "shelved");
      const min = logs.filter((l) => l.personId === p.id && !l.readTo && l.onDate >= year).reduce((s, l) => s + l.minutes, 0);
      lines.push(`${p.displayName}: ${shelved.length} on the shelf (${levelFor(shelved.length).name}), ${min} min read at home this year.`);
      if (shelved.length) lines.push(`  Shelf: ${shelved.map((b) => b.title).join("; ")}`);
      for (const b of mine.filter((x) => x.status === "reading")) lines.push(`  Reading: ${b.title}${b.totalPages ? `, page ${b.currentPage} of ${b.totalPages}` : ""}`);
      for (const b of mine.filter((x) => x.status === "finished"))
        lines.push(`  Finished, waiting to be shelved: ${b.title}${b.tellBest ? `. Best part: "${b.tellBest}". On their team: ${b.tellTeam}. Rated ${b.rating}/5.` : ". Hasn't told it back yet."}`);
    }
    lines.push(`Reward for finishing a book: ${FINISH_REWARD_LABEL[finishReward]}, plus points (10 + 1 per 10 pages, max 60). The movie unlocks only for books with a movie.`);
    if (trail) {
      const pr = trailProgress(trail, logs);
      lines.push(`Family trail "${trail.title}": ${pr.minutes} of ${trail.targetMinutes} min. Rewards: ${trail.checkpoints.map((c) => `${c.at} min ${c.reward}${pr.minutes >= c.at ? " (reached)" : ""}`).join(", ")}.`);
    } else lines.push("No family trail set.");
    return { content: lines.join("\n") };
  },
};

const startBookTool: AgentTool = {
  name: "start_book",
  status: "Adding a book",
  pillar: "mind",
  description: "Start a new book on someone's list (title, optional author, pages, series and book number, whether it has a movie).",
  input_schema: {
    type: "object",
    properties: {
      ...personProp,
      title: { type: "string" },
      author: { type: "string" },
      pages: { type: "integer", minimum: 1, maximum: 5000 },
      series: { type: "string" },
      series_no: { type: "integer", minimum: 1, maximum: 99 },
      has_movie: { type: "boolean" },
    },
    required: ["title"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    if (readToMe(p.role)) throw new ToolInputError(`${p.displayName} is read to. Use log_read_aloud.`);
    const title = read.str(input, "title", 120);
    if (!title) throw new ToolInputError("What's the book called?");
    await startBook(p.id, { title, author: read.str(input, "author", 80) ?? "", pages: read.num(input, "pages"), series: read.str(input, "series", 60) ?? "", seriesNo: read.num(input, "series_no"), hasMovie: read.bool(input, "has_movie") ?? false });
    return { content: `Started ${title} for ${p.displayName}.`, summary: `${p.displayName} started ${title}` };
  },
};

const logReadingTool: AgentTool = {
  name: "log_reading",
  status: "Logging reading",
  pillar: "mind",
  description: "Log reading at home: minutes, and optionally the page they got to in a book they're reading. Minutes move the family trail.",
  input_schema: {
    type: "object",
    properties: { ...personProp, minutes: { type: "integer", minimum: 1, maximum: 300 }, page: { type: "integer", minimum: 0 }, book: { type: "string", description: "Title words of the book, if any" } },
    required: ["minutes"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    const minutes = Math.round(read.num(input, "minutes") ?? 0);
    const { books } = await loadReading();
    const ref = read.str(input, "book", 120);
    const b = findBook(books, p.id, ref, ["reading"]);
    if (ref && !b) throw new ToolInputError(`${p.displayName} isn't reading a book called "${ref}". Call get_reading or start_book.`);
    await logReading(p.id, b?.id ?? null, minutes, read.num(input, "page"));
    return { content: `Logged ${minutes} min for ${p.displayName}${b ? ` (${b.title})` : ""}.`, summary: `${p.displayName} read ${minutes} min` };
  },
};

const finishBookTool: AgentTool = {
  name: "finish_book",
  status: "Finishing a book",
  pillar: "mind",
  description: "Mark a book finished with the tell-back: the best part, who they'd want on their team, and a 1-5 rating. Ask the kid these in their own words first. A parent then shelves it.",
  input_schema: {
    type: "object",
    properties: { ...personProp, book: { type: "string" }, best_part: { type: "string" }, team_pick: { type: "string" }, rating: { type: "integer", minimum: 1, maximum: 5 }, has_movie: { type: "boolean" } },
    required: ["best_part", "team_pick", "rating"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    const { books } = await loadReading();
    const b = findBook(books, p.id, read.str(input, "book", 120), ["reading", "finished"]);
    if (!b) throw new ToolInputError("Which book? Call get_reading for titles.");
    await finishBook(b.id, { best: read.str(input, "best_part", 400) ?? "", team: read.str(input, "team_pick", 80) ?? "", rating: read.num(input, "rating") ?? 0, hasMovie: read.bool(input, "has_movie") ?? undefined });
    return { content: `${b.title} is finished. Mom and Dad got the answers and will shelve it (+${bookPoints(b.totalPages)} points).`, summary: `${p.displayName} finished ${b.title}` };
  },
};

const shelveTool: AgentTool = {
  name: "shelve_book",
  status: "Shelving a book",
  pillar: "mind",
  description: "Parents: put a kid's finished book on their shelf. Pays its points and earns the finish reward. Read their tell-back with get_reading first.",
  input_schema: { type: "object", properties: { person: { type: "string" }, book: { type: "string" } }, required: ["person"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    const { books } = await loadReading();
    const b = findBook(books, p.id, read.str(input, "book", 120), ["finished"]);
    if (!b) throw new ToolInputError(`No finished book waiting for ${p.displayName}.`);
    await shelveBook(b.id);
    return { content: `Shelved ${b.title} for ${p.displayName}: +${bookPoints(b.totalPages)} points.`, summary: `Shelved ${b.title} for ${p.displayName}` };
  },
};

const readAloudTool: AgentTool = {
  name: "log_read_aloud",
  status: "Logging a read-aloud",
  pillar: "mind",
  description: "Someone read a book to one of the little ones (Rome). Counts toward 1,000 books before kindergarten and the family trail. A big kid who reads earns 2 points.",
  input_schema: {
    type: "object",
    properties: { to: { type: "string", description: "Little one's name. Leave out for Rome." }, reader: { type: "string", description: "Who read. Leave out for yourself." }, title: { type: "string" }, minutes: { type: "integer", minimum: 1, maximum: 120 } },
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const toRef = read.str(input, "to", 40);
    const to = toRef ? findPerson(ctx.people, toRef) : ctx.people.find((p) => readToMe(p.role));
    if (!to || !readToMe(to.role)) throw new ToolInputError("Read-alouds are for the little ones.");
    const reader = person(ctx, input, "reader");
    const title = read.str(input, "title", 120);
    await readAloud(to.id, reader.id, title ?? "", Math.round(read.num(input, "minutes") ?? 10));
    return { content: `Logged: ${reader.displayName} read ${title ?? "a book"} to ${to.displayName}.`, summary: `${reader.displayName} read to ${to.displayName}` };
  },
};

const trailTool: AgentTool = {
  name: "set_reading_trail",
  status: "Setting the family trail",
  pillar: "mind",
  description: "Parents: set the family reading trail: a name, total minutes, and rewards at minute marks. Minutes read at home by everyone move the family along it.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string" },
      total_minutes: { type: "integer", minimum: 60, maximum: 100000 },
      rewards: { type: "array", items: { type: "object", properties: { at_minutes: { type: "integer" }, reward: { type: "string" } }, required: ["at_minutes", "reward"] } },
    },
    required: ["title", "total_minutes", "rewards"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(_ctx, input) {
    const rewards = Array.isArray(input.rewards) ? (input.rewards as { at_minutes?: unknown; reward?: unknown }[]) : [];
    const lines = rewards.map((r) => `${Number(r.at_minutes)} ${String(r.reward ?? "").slice(0, 60)}`).join("\n");
    const title = read.str(input, "title", 60) ?? "Family trail";
    await saveTrail({ title, target: read.num(input, "total_minutes") ?? 0, checkpoints: lines });
    return { content: `Trail "${title}" saved.`, summary: `Reading trail: ${title}` };
  },
};

export const readingTools: AgentTool[] = [getReading, startBookTool, logReadingTool, finishBookTool, shelveTool, readAloudTool, trailTool];
