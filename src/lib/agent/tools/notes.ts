import "server-only";
import { notes } from "@/lib/notes";
import { notify, pushReady } from "@/lib/push";
import type { Person } from "@/lib/types";
import { fmtWhen } from "../time";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/**
 * Reaching the family from Mom and Dad's AI: notes on the kitchen board and kid screens, and push
 * notifications to phones. Built so a parent's scheduled ChatGPT/Claude routine can say
 * "Rocky, soccer in 30 minutes" without anyone opening the app.
 */

const name = (ctx: ToolContext, id: string | null) => (id ? ctx.people.find((p) => p.id === id)?.displayName ?? "Someone" : "Everyone");

/** "everyone", "kids", "parents", or a list of first names. */
function audience(ctx: ToolContext, raw: unknown): Person[] {
  const list = (Array.isArray(raw) ? raw : [raw]).filter((x): x is string => typeof x === "string" && x.trim() !== "");
  if (!list.length) throw new ToolInputError("Who is it for? Use first names, \"kids\", \"parents\" or \"everyone\".");
  const out = new Map<string, Person>();
  for (const ref of list) {
    const k = ref.trim().toLowerCase();
    const group =
      k === "everyone" || k === "family" ? ctx.people
      : k === "kids" ? ctx.people.filter((p) => p.role !== "parent")
      : k === "parents" ? ctx.people.filter((p) => p.role === "parent")
      : null;
    if (group) group.forEach((p) => out.set(p.id, p));
    else {
      const p = findPerson(ctx.people, ref);
      if (!p) throw new ToolInputError(`No one named "${ref}".`);
      out.set(p.id, p);
    }
  }
  return [...out.values()];
}

function noPhone(people: Person[], reached: number) {
  if (!pushReady) return " Notifications aren't set up on the server, so no phone was buzzed.";
  if (reached === 0) return ` None of ${people.map((p) => p.displayName).join(", ")} has notifications on, so no phone was buzzed.`;
  return ` Buzzed ${reached} device${reached === 1 ? "" : "s"}.`;
}

const postNote: AgentTool = {
  name: "post_note",
  status: "Posting a note",
  description:
    "Put a short note on the kitchen board and on the kid's own screen, and buzz their phone if they have notifications on. Good for reminders from routines: \"Rocky, soccer practice at 5:30, cleats are by the door.\" for: one first name, or \"everyone\". A personal note stays until they tap Got it or it expires; a family note stays until it expires. Keep it warm and short.",
  input_schema: {
    type: "object",
    properties: {
      for: { type: "string", description: "First name, or \"everyone\"" },
      text: { type: "string", description: "The note, under 300 characters" },
      hours: { type: "number", description: "How long it shows, 1-72. Default 12." },
      buzz: { type: "boolean", description: "Also send a push notification. Default true." },
    },
    required: ["for", "text"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const text = read.str(input, "text", 300);
    if (!text) throw new ToolInputError("What should the note say?");
    const who = (read.str(input, "for", 40) ?? "everyone").toLowerCase();
    const everyone = who === "everyone" || who === "family";
    const forPerson = everyone ? null : findPerson(ctx.people, who);
    if (!everyone && !forPerson) throw new ToolInputError(`No one named "${who}".`);
    const hours = Math.min(72, Math.max(1, Math.round(read.num(input, "hours") ?? 12)));
    const note = await notes.add({ forPerson: forPerson?.id ?? null, fromPerson: ctx.speaker.id, body: text, hours });
    let tail = "";
    if (input.buzz !== false) {
      const targets = forPerson ? [forPerson] : ctx.people.filter((p) => p.id !== ctx.speaker.id);
      const reached = await notify(targets.map((p) => p.id), { title: `Note from ${ctx.speaker.displayName}`, body: text, url: forPerson ? `/me/${forPerson.slug}` : "/" });
      tail = noPhone(targets, reached);
    }
    const to = forPerson?.displayName ?? "the family";
    return { content: `Note for ${to} is on the board until ${fmtWhen(note.expiresAt)}. [note id ${note.id}]${tail}`, summary: `Note for ${to}: ${text}` };
  },
};

const sendPush: AgentTool = {
  name: "send_notification",
  status: "Sending a notification",
  description:
    "Send a push notification to people's phones without putting a note on the board. to: first names, \"kids\", \"parents\" or \"everyone\". Only reaches people who turned notifications on in the app (the little kids usually haven't; use post_note for them).",
  input_schema: {
    type: "object",
    properties: {
      to: { type: "array", items: { type: "string" }, description: "First names, or \"kids\" / \"parents\" / \"everyone\"" },
      title: { type: "string", description: "Short, like \"Leaving in 10\"" },
      body: { type: "string" },
    },
    required: ["to", "title"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const title = read.str(input, "title", 60);
    if (!title) throw new ToolInputError("Need a title.");
    const people = audience(ctx, input.to);
    const reached = await notify(people.map((p) => p.id), { title, body: read.str(input, "body", 200) ?? "", url: "/" });
    const names = people.map((p) => p.displayName).join(", ");
    return {
      content: `Sent "${title}" to ${names}.${noPhone(people, reached)}`,
      summary: reached ? `Notified ${names}: ${title}` : undefined,
    };
  },
};

const listNotes: AgentTool = {
  name: "list_notes",
  status: "Checking the notes",
  description: "Notes on the board now and from the last 3 days: who they're for, whether the kid tapped Got it, and when they expire.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx) {
    const all = await notes.recent();
    if (!all.length) return { content: "No notes in the last 3 days." };
    const now = Date.now();
    return {
      content: all
        .map((n) => {
          const state = n.seenAt ? `seen ${fmtWhen(n.seenAt)}` : new Date(n.expiresAt).getTime() < now ? "expired" : `showing until ${fmtWhen(n.expiresAt)}`;
          return `- For ${name(ctx, n.forPerson)} (from ${name(ctx, n.fromPerson)}, ${fmtWhen(n.createdAt)}): "${n.body}" — ${state} [note id ${n.id}]`;
        })
        .join("\n"),
    };
  },
};

const clearNote: AgentTool = {
  name: "clear_note",
  status: "Taking down a note",
  description: "Take a note off the board (use the note id from list_notes or post_note).",
  input_schema: { type: "object", properties: { note_id: { type: "string" } }, required: ["note_id"], additionalProperties: false },
  access: { parent: "direct" },
  async run(_ctx, input) {
    const id = read.str(input, "note_id", 80);
    const n = (await notes.recent()).find((x) => x.id === id);
    if (!n) throw new ToolInputError("No note with that id.");
    await notes.remove(n.id);
    return { content: "Note taken down.", summary: `Took down note: ${n.body}` };
  },
};

export const noteTools: AgentTool[] = [postNote, sendPush, listNotes, clearNote];
