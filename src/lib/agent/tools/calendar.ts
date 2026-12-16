import "server-only";
import { todayISO } from "@/lib/dates";
import { calendar as cal } from "@/lib/calendar/data";
import type { EventInput } from "@/lib/calendar/ics";
import { autoTarget } from "@/lib/calendar/routing";
import { createEvent, deleteEvent, syncFamily, updateEvent } from "@/lib/calendar/sync";
import { addDays, denverDay, denverHM, denverToDate } from "@/lib/calendar/time";
import { GRANDPARENTS, REPEAT_LABEL, REPEAT_RULE, repeatFromRule, type CalEvent, type Repeat } from "@/lib/calendar/types";
import type { Person } from "@/lib/types";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";
import { fmtWhen } from "../time";

/**
 * Jarvis's calendar tools. They read and write the same calendar as the Calendar screen, so an event
 * Jarvis adds lands in Apple Calendar too (in that person's own calendar when there is one).
 */

const REPEATS = Object.keys(REPEAT_RULE) as Repeat[];
const HM = /^([01]?\d|2[0-3]):[0-5]\d$/;

function day(input: Record<string, unknown>, key: string, fallback?: string): string {
  const v = read.str(input, key, 20) ?? fallback;
  if (!v) throw new ToolInputError(`Need ${key} (YYYY-MM-DD).`);
  if (v === "today") return todayISO();
  if (v === "tomorrow") return addDays(todayISO(), 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ToolInputError(`Use a date like 2026-12-18 for ${key}.`);
  return v;
}

function time(input: Record<string, unknown>, key: string): string | null {
  const v = read.str(input, key, 5);
  if (!v) return null;
  if (!HM.test(v)) throw new ToolInputError(`Use 24-hour HH:MM for ${key}, like 17:30.`);
  return v.padStart(5, "0");
}

/** Names in, ids out. "grandparents" (or grandma/grandpa) is its own tag. */
function whoIds(ctx: ToolContext, input: Record<string, unknown>): string[] | null {
  const v = input.who;
  if (v === undefined) return null;
  if (!Array.isArray(v)) throw new ToolInputError("who must be a list of first names.");
  const ids = new Set<string>();
  for (const raw of v.slice(0, 10)) {
    if (typeof raw !== "string") continue;
    const k = raw.trim().toLowerCase();
    if (/^(grand(parents?|ma|pa|mother|father)|nana|papa)$/.test(k)) { ids.add(GRANDPARENTS); continue; }
    if (k === "everyone" || k === "family") { ctx.people.forEach((p) => ids.add(p.id)); continue; }
    const p = findPerson(ctx.people, raw);
    if (!p) throw new ToolInputError(`No one named "${raw}". People: ${ctx.people.map((x) => x.displayName).join(", ")}, Grandparents.`);
    ids.add(p.id);
  }
  return [...ids];
}

function names(ids: string[], people: Person[]) {
  return ids.map((id) => (id === GRANDPARENTS ? "Grandparents" : people.find((p) => p.id === id)?.displayName ?? "?")).join(", ");
}

function when(e: CalEvent) {
  if (e.allDay) {
    const last = e.end ? addDays(denverDay(e.end), -1) : denverDay(e.start);
    const first = denverDay(e.start);
    return last > first ? `${first} to ${last}, all day` : `${first}, all day`;
  }
  return `${fmtWhen(e.start)}${e.end ? ` to ${denverHM(e.end)}` : ""}`;
}

async function sourceNames() {
  return new Map((await cal.sources()).map((s) => [s.id, s.name]));
}

async function findEvent(id: string | null): Promise<CalEvent> {
  if (!id) throw new ToolInputError("Need event_id. Call get_calendar.");
  const e = await cal.event(id);
  if (!e) throw new ToolInputError("No event with that id. Call get_calendar for current ids.");
  return e;
}

function inputFrom(ctx: ToolContext, input: Record<string, unknown>, base?: CalEvent): EventInput {
  const title = read.str(input, "title", 120) ?? base?.title ?? null;
  if (!title) throw new ToolInputError("Need a title.");
  const d = day(input, "date", base ? denverDay(base.start) : undefined);
  const allDay = read.bool(input, "all_day") ?? (input.start_time === undefined && base ? base.allDay : false);
  let start = allDay ? null : time(input, "start_time") ?? (base && !base.allDay ? denverHM(base.start) : null);
  if (!allDay && !start) throw new ToolInputError("Need start_time (24-hour HH:MM), or set all_day.");
  let endDay = d;
  let end: string | null = null;
  if (allDay) {
    const last = read.str(input, "end_date", 10);
    if (last) endDay = day(input, "end_date");
    else if (base?.allDay && base.end && !read.str(input, "date", 10)) endDay = addDays(denverDay(base.end), -1);
    if (endDay < d) endDay = d;
  } else {
    end = time(input, "end_time");
    if (!end) {
      // keep the old length when moving; otherwise an hour
      const len = base && !base.allDay && base.end ? Date.parse(base.end) - Date.parse(base.start) : 3600000;
      const s = denverToDate(d, start!);
      const e = new Date(s.getTime() + len);
      endDay = denverDay(e);
      end = denverHM(e);
    } else if (end <= start!) endDay = addDays(d, 1);
    start = start!;
  }
  const rep = read.str(input, "repeat", 12);
  if (rep && !REPEATS.includes(rep as Repeat)) throw new ToolInputError(`repeat must be one of ${REPEATS.join(", ")}.`);
  return {
    title,
    notes: input.notes === undefined ? base?.notes ?? null : read.str(input, "notes", 500),
    location: input.location === undefined ? base?.location ?? null : read.str(input, "location", 160),
    day: d,
    startTime: start,
    endDay,
    endTime: end,
    allDay,
    people: whoIds(ctx, input) ?? base?.people ?? [],
    rrule: rep ? REPEAT_RULE[rep as Repeat] : base ? undefined : null,
  };
}

const describe = (x: EventInput) =>
  `"${x.title}" ${x.allDay ? `${x.day}${x.endDay > x.day ? ` to ${x.endDay}` : ""}, all day` : `${x.day} ${x.startTime}-${x.endTime}`}`;

const eventProps = {
  title: { type: "string", description: 'Short, e.g. "Rocky soccer practice"' },
  date: { type: "string", description: 'YYYY-MM-DD, "today" or "tomorrow" (Mountain time)' },
  start_time: { type: "string", description: "24-hour HH:MM, Mountain time" },
  end_time: { type: "string", description: "24-hour HH:MM. Leave out for one hour." },
  all_day: { type: "boolean" },
  end_date: { type: "string", description: "Last day of a multi-day all-day event, YYYY-MM-DD" },
  who: { type: "array", items: { type: "string" }, description: 'First names it is for, e.g. ["Rocky","Dad"]. "Grandparents" works too. Sets their color and which Apple calendar it goes in.' },
  location: { type: "string" },
  notes: { type: "string" },
  repeat: { type: "string", enum: REPEATS, description: "none, daily, weekdays (school days), weekly, biweekly or monthly" },
};

const getCalendar: AgentTool = {
  name: "get_calendar",
  status: "Checking the calendar",
  description:
    "The family calendar (Workman plus the synced Apple calendars), from a start date for a number of days. Each event lists its time (Mountain), who it's for, place, which calendar, and an id for update_event or remove_event. Pass who to see one person's events.",
  input_schema: {
    type: "object",
    properties: {
      date: { type: "string", description: 'Start date: "today", "tomorrow" or YYYY-MM-DD' },
      days: { type: "integer", minimum: 1, maximum: 31, description: "How many days. Default 1." },
      who: { type: "array", items: { type: "string" }, description: "Only events for these people (first names)." },
    },
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const start = day(input, "date", "today");
    const days = Math.min(31, Math.max(1, Math.round(read.num(input, "days") ?? 1)));
    try { await syncFamily(); } catch { /* show what we have */ }
    const only = whoIds(ctx, input);
    const [list, srcs] = await Promise.all([
      cal.events(denverToDate(start).toISOString(), denverToDate(addDays(start, days)).toISOString()),
      sourceNames(),
    ]);
    const shown = only?.length ? list.filter((e) => e.people.some((p) => only.includes(p))) : list;
    if (!shown.length) return { content: `Nothing on the calendar from ${start} for ${days} day(s)${only?.length ? ` for ${names(only, ctx.people)}` : ""}.` };
    return {
      content: shown
        .slice(0, 80)
        .map((e) => {
          const bits = [
            e.people.length ? `for ${names(e.people, ctx.people)}` : "",
            e.location ? `at ${e.location}` : "",
            e.recurring ? `repeats ${REPEAT_LABEL[repeatFromRule(e.rrule)].toLowerCase()}` : "",
            e.sourceId ? `Apple calendar "${srcs.get(e.sourceId) ?? "?"}"` : "Workman only",
          ].filter(Boolean);
          return `- ${when(e)}: ${e.title} (${bits.join("; ")}) [id ${e.id}]`;
        })
        .join("\n"),
    };
  },
};

const addEvent: AgentTool = {
  name: "add_event",
  status: "Adding to the calendar",
  pillar: "legacy",
  description:
    "Put an event on the family calendar. It goes to Apple Calendar too: into that person's own calendar when it's for one person and they have one, otherwise the shared family calendar. Convert words like 'Thursday at 5' into date and 24-hour time using the Now block. Always set who. For kids and Leo this becomes a request Mom or Dad approve.",
  input_schema: { type: "object", properties: eventProps, required: ["title", "date"], additionalProperties: false },
  access: { parent: "direct", teen: "request", kid: "request" },
  async run(ctx, input) {
    const x = inputFrom(ctx, input);
    const [sources] = await Promise.all([cal.sources()]);
    const to = autoTarget(x.people, sources, ctx.people);
    const made = await createEvent(x, to?.id ?? null);
    return {
      content: `Added ${describe(x)}${x.people.length ? ` for ${names(x.people, ctx.people)}` : ""} to ${made.where === "Workman" ? "Workman (no Apple calendar connected yet)" : `Apple calendar "${made.where}"`}.${made.id ? ` [id ${made.id}]` : ""}`,
      summary: `Added ${x.title}, ${x.allDay ? x.day : fmtWhen(denverToDate(x.day, x.startTime!).toISOString())}`,
    };
  },
  async toRequest(ctx, input) {
    const x = inputFrom(ctx, input);
    return { kind: "event", summary: `${ctx.speaker.displayName} wants to add ${describe(x)}${x.people.length ? ` for ${names(x.people, ctx.people)}` : ""}` };
  },
};

const updateEventTool: AgentTool = {
  name: "update_event",
  status: "Changing the calendar",
  pillar: "legacy",
  description:
    "Change an event: move it, rename it, change who it's for, place, notes, or how it repeats. Only send the fields that change. For a repeating event this changes the whole series. Get the id from get_calendar.",
  input_schema: {
    type: "object",
    properties: { event_id: { type: "string" }, ...eventProps },
    required: ["event_id"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const e = await findEvent(read.str(input, "event_id", 200));
    const x = inputFrom(ctx, input, e);
    await updateEvent(e, x);
    return { content: `Updated to ${describe(x)}.`, summary: `Changed ${x.title}` };
  },
};

const removeEvent: AgentTool = {
  name: "remove_event",
  status: "Removing from the calendar",
  description:
    "Take an event off the family calendar (and Apple Calendar). For a repeating event, scope 'one' skips just that day and 'all' deletes the series. Get the id from get_calendar. The parent taps Confirm first.",
  input_schema: {
    type: "object",
    properties: { event_id: { type: "string" }, scope: { type: "string", enum: ["one", "all"], description: "Repeating events only. Default one." } },
    required: ["event_id"],
    additionalProperties: false,
  },
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    const e = await findEvent(read.str(input, "event_id", 200));
    const all = e.recurring && read.str(input, "scope", 3) === "all";
    return all ? `Delete every "${e.title}" (the whole series)` : `Remove "${e.title}" (${when(e)}) from the calendar`;
  },
  async run(_ctx, input) {
    const e = await findEvent(read.str(input, "event_id", 200));
    const scope = read.str(input, "scope", 3) === "all" ? "all" : "one";
    await deleteEvent(e, scope);
    return { content: `Removed "${e.title}"${e.recurring ? (scope === "all" ? " (whole series)" : " (just that day)") : ""}.`, summary: `Removed ${e.title}, ${when(e)}` };
  },
};

export const calendarTools: AgentTool[] = [getCalendar, addEvent, updateEventTool, removeEvent];
