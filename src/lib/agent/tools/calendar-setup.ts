import "server-only";
import { calendar } from "@/lib/calendar/data";
import { refreshCalendars, syncFamily } from "@/lib/calendar/sync";
import { GRANDPARENTS, type CalSource } from "@/lib/calendar/types";
import { siteUrl } from "@/lib/site";
import { fmtWhen } from "../time";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/**
 * Calendar settings for a parent's agent: which calendars show, whose they are, shared links and sync.
 * Connecting an Apple ID stays in the app, because a password should never pass through a chat.
 */

type Input = Record<string, unknown>;
const message = (e: unknown) => (e instanceof Error ? e.message : "The calendar didn't answer.");

function whoIds(ctx: ToolContext, v: unknown): string[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) throw new ToolInputError("who must be a list of first names.");
  return [...new Set(v.map((raw) => {
    if (typeof raw === "string" && raw.trim().toLowerCase() === "grandparents") return GRANDPARENTS;
    const p = findPerson(ctx.people, raw);
    if (!p) throw new ToolInputError(`No one named "${String(raw)}". "Grandparents" works too.`);
    return p.id;
  }))];
}
const names = (ctx: ToolContext, ids: string[]) => ids.map((id) => (id === GRANDPARENTS ? "Grandparents" : ctx.people.find((p) => p.id === id)?.displayName ?? "?")).join(", ") || "no one tagged";

async function source(input: Input): Promise<CalSource> {
  const s = (await calendar.sources()).find((x) => x.id === read.str(input, "calendar_id", 80));
  if (!s) throw new ToolInputError("No calendar with that id. Call get_calendar_settings.");
  return s;
}
async function account(input: Input) {
  const a = (await calendar.accounts()).find((x) => x.id === read.str(input, "account_id", 80));
  if (!a) throw new ToolInputError("No Apple account with that id. Call get_calendar_settings.");
  return a;
}
const LINKS = { feed: "Grandparents' calendar link", sitter: "Sitter page" } as const;
const linkUrl = async (kind: keyof typeof LINKS, token: string) => (kind === "feed" ? `${await siteUrl()}/api/calendar/feed/${token}.ics` : `${await siteUrl()}/sitter/${token}`);

const who = { type: "array", items: { type: "string" }, description: 'First names, or "Grandparents"' };
const calendarId = { type: "string", description: "From get_calendar_settings" };

const settings: AgentTool = {
  name: "get_calendar_settings",
  status: "Checking calendar settings",
  description: "Connected Apple accounts and calendars (shown or hidden, whose they are, last sync, problems), plus the private grandparents' calendar link and sitter page link. Anyone with those links can open them, so only give them to a parent.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx) {
    const [accounts, sources, feed, sitter] = await Promise.all([calendar.accounts(), calendar.sources(), calendar.link("feed"), calendar.link("sitter")]);
    return {
      content: [
        "Apple accounts:",
        ...(accounts.length ? accounts.map((a) => `- ${a.label}: ${a.status}${a.lastError ? ` (${a.lastError})` : ""} [account id ${a.id}]`) : ["- None. A parent connects one in the app under Calendar, Settings."]),
        "Calendars:",
        ...(sources.length
          ? sources.map((s) => `- ${s.name}: ${s.enabled ? "showing" : "hidden"}, ${s.kind === "ics" ? "read-only link" : "Apple"}, for ${names(ctx, s.people)}${s.isTarget ? ", new events go here" : ""}${s.inFeed ? ", shared with grandparents" : ""}, synced ${s.lastSyncedAt ? fmtWhen(s.lastSyncedAt) : "never"}${s.lastError ? `, problem: ${s.lastError}` : ""} [calendar id ${s.id}]`)
          : ["- None."]),
        `${LINKS.feed}: ${await linkUrl("feed", feed)}`,
        `${LINKS.sitter}: ${await linkUrl("sitter", sitter)}`,
      ].join("\n"),
    };
  },
};

const update: AgentTool = {
  name: "update_calendar_settings",
  status: "Updating the calendar",
  description: "Change one connected calendar: show or hide it, whose it is, whether grandparents see it, and whether new events go there. Anything left out stays the same.",
  input_schema: {
    type: "object",
    properties: { calendar_id: calendarId, show: { type: "boolean" }, who, share_with_grandparents: { type: "boolean" }, new_events_here: { type: "boolean" } },
    required: ["calendar_id"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const s = await source(input);
    const target = read.bool(input, "new_events_here");
    if (target && s.kind === "ics") throw new ToolInputError(`"${s.name}" is a read-only link, so new events can't go there.`);
    await calendar.updateSource(s.id, {
      enabled: read.bool(input, "show") ?? s.enabled,
      inFeed: read.bool(input, "share_with_grandparents") ?? s.inFeed,
      people: whoIds(ctx, input.who) ?? s.people,
    });
    if (target) await calendar.setTarget(s.id);
    else if (target === false && s.isTarget) await calendar.setTarget(null);
    await syncFamily({ force: true, sourceId: s.id }).catch(() => undefined);
    return { content: `Updated "${s.name}".`, summary: `Updated calendar: ${s.name}` };
  },
};

const addLink: AgentTool = {
  name: "add_calendar_link",
  status: "Adding a calendar link",
  description: "Subscribe to a shared calendar by its link (webcal:// or https://), like a team or school schedule. Read-only.",
  input_schema: { type: "object", properties: { name: { type: "string" }, url: { type: "string" }, who }, required: ["name", "url"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const url = read.str(input, "url", 1000);
    const name = read.str(input, "name", 80);
    if (!name || !url || !/^(webcal|https):\/\//i.test(url)) throw new ToolInputError("Need a name and a link that starts with webcal:// or https://.");
    if ((await calendar.sources()).some((s) => s.url === url)) throw new ToolInputError("That link is already connected.");
    await calendar.addSources([{ accountId: null, kind: "ics", url, name, color: null, enabled: true, isTarget: false, inFeed: false, people: whoIds(ctx, input.who) ?? [] }]);
    const s = (await calendar.sources()).find((x) => x.url === url);
    const errors = s ? (await syncFamily({ force: true, sourceId: s.id })).errors : [];
    return { content: `Added "${name}".${errors.length ? ` It hasn't loaded yet: ${errors[0]}` : ""}`, summary: `Added calendar link: ${name}` };
  },
};

const sync: AgentTool = {
  name: "sync_calendar",
  status: "Syncing calendars",
  description: "Sync every connected calendar now. With account_id, also look for new calendars in that Apple account.",
  input_schema: { type: "object", properties: { account_id: { type: "string", description: "From get_calendar_settings" } }, additionalProperties: false },
  access: { parent: "direct" },
  async run(_ctx, input) {
    if (input.account_id !== undefined) {
      const a = await account(input);
      try {
        await refreshCalendars(a.id);
      } catch (e) {
        throw new ToolInputError(message(e));
      }
    }
    const r = await syncFamily({ force: true });
    return { content: `Checked ${r.checked} calendar(s), ${r.updated} had changes.${r.errors.length ? ` Problems: ${r.errors.join("; ")}` : ""}` };
  },
};

const removeLink: AgentTool = {
  name: "remove_calendar_link",
  status: "Removing a calendar link",
  description: "Remove a read-only calendar link and its events from the app. For an Apple calendar, hide it with update_calendar_settings instead.",
  input_schema: { type: "object", properties: { calendar_id: calendarId }, required: ["calendar_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    return `Remove the calendar link "${(await source(input)).name}"`;
  },
  async run(_ctx, input) {
    const s = await source(input);
    if (s.kind !== "ics") throw new ToolInputError(`"${s.name}" is an Apple calendar. Hide it with update_calendar_settings.`);
    await calendar.removeSource(s.id);
    return { content: `Removed "${s.name}".`, summary: `Removed calendar link: ${s.name}` };
  },
};

const disconnect: AgentTool = {
  name: "disconnect_apple_calendar",
  status: "Disconnecting Apple Calendar",
  description: "Disconnect an Apple account from the app. Events stay in Apple Calendar. Reconnecting needs a parent and a password, in the app.",
  input_schema: { type: "object", properties: { account_id: { type: "string", description: "From get_calendar_settings" } }, required: ["account_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    return `Disconnect ${(await account(input)).label}`;
  },
  async run(_ctx, input) {
    const a = await account(input);
    await calendar.removeAccount(a.id);
    return { content: `Disconnected ${a.label}.`, summary: `Disconnected ${a.label}` };
  },
};

const resetLink: AgentTool = {
  name: "reset_calendar_link",
  status: "Making a new link",
  description: "Replace the grandparents' calendar link (feed) or the sitter page link (sitter). The old link stops working for everyone who has it.",
  input_schema: { type: "object", properties: { which: { type: "string", enum: Object.keys(LINKS) } }, required: ["which"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    return `Replace the ${LINKS[linkKind(input)].toLowerCase()} (the old one stops working)`;
  },
  async run(_ctx, input) {
    const kind = linkKind(input);
    const token = await calendar.resetLink(kind);
    return { content: `New ${LINKS[kind].toLowerCase()}: ${await linkUrl(kind, token)}`, summary: `Replaced the ${LINKS[kind].toLowerCase()}` };
  },
};
function linkKind(input: Input): keyof typeof LINKS {
  const k = read.str(input, "which");
  if (k !== "feed" && k !== "sitter") throw new ToolInputError("which must be feed or sitter.");
  return k;
}

export const calendarSetupTools: AgentTool[] = [settings, update, addLink, sync, removeLink, disconnect, resetLink];
