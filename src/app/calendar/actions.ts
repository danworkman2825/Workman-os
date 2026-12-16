"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { calendarEditor } from "@/lib/calendar/access";
import { calendar } from "@/lib/calendar/data";
import type { EventInput } from "@/lib/calendar/ics";
import { connectApple, createEvent, deleteEvent, refreshCalendars, syncFamily, updateEvent } from "@/lib/calendar/sync";
import { autoTarget } from "@/lib/calendar/routing";
import { addDays } from "@/lib/calendar/time";
import { store } from "@/lib/store";
import { REPEAT_RULE, type Repeat } from "@/lib/calendar/types";

export type FormState = { error: string | null };

async function requireEditor() {
  const p = await calendarEditor();
  if (!p) throw new Error("Only Dad or Mom can change the calendar, from their own phone.");
  return p;
}

const str = (v: FormDataEntryValue | null) => (typeof v === "string" && v.trim() ? v.trim() : null);
const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
function done() {
  revalidatePath("/", "layout");
}

function readEvent(form: FormData): EventInput {
  const title = str(form.get("title"));
  if (!title) throw new Error("Give it a name.");
  const day = str(form.get("day"));
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Pick a day.");
  const allDay = form.get("allDay") === "on";
  const startTime = allDay ? null : str(form.get("start"));
  if (!allDay && !startTime) throw new Error("Pick a start time, or make it all day.");
  let endDay = str(form.get("endDay")) ?? day;
  let endTime = allDay ? null : str(form.get("end"));
  if (!allDay) {
    // an end time before the start means it ends after midnight
    if (!endTime) endTime = startTime;
    if (endDay === day && endTime! < startTime!) endDay = addDays(day, 1);
  }
  if (endDay < day) endDay = day;
  const repeat = str(form.get("repeat"));
  const rrule = repeat === "keep" || repeat === null ? undefined : REPEAT_RULE[repeat as Repeat] ?? null;
  return {
    title,
    notes: str(form.get("notes")),
    location: str(form.get("location")),
    day, startTime, endDay, endTime, allDay,
    people: form.getAll("people").filter((x): x is string => typeof x === "string" && Boolean(x)),
    rrule,
  };
}

export async function saveEvent(_: FormState, form: FormData): Promise<FormState> {
  let to: string;
  try {
    await requireEditor();
    const x = readEvent(form);
    const id = str(form.get("id"));
    if (id) {
      const ev = await calendar.event(id);
      if (!ev) throw new Error("That event is gone. It may have been deleted in Apple Calendar.");
      await updateEvent(ev, x);
      to = `/calendar?view=agenda&d=${x.day}`;
    } else {
      let where = str(form.get("calendar"));
      if (where === "auto") {
        const [sources, people] = await Promise.all([calendar.sources(), store.people()]);
        where = autoTarget(x.people, sources, people)?.id ?? null;
      }
      await createEvent({ ...x, rrule: x.rrule ?? null }, where && where !== "workman" ? where : null);
      to = `/calendar?view=agenda&d=${x.day}`;
    }
  } catch (e) {
    return { error: msg(e) };
  }
  done();
  redirect(to);
}

export async function removeEvent(_: FormState, form: FormData): Promise<FormState> {
  try {
    await requireEditor();
    const id = str(form.get("id"));
    const ev = id ? await calendar.event(id) : null;
    if (!ev) throw new Error("That event is already gone.");
    await deleteEvent(ev, form.get("scope") === "one" ? "one" : "all");
  } catch (e) {
    return { error: msg(e) };
  }
  done();
  redirect("/calendar");
}

export async function connectAppleAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const me = await requireEditor();
    const username = str(form.get("username"));
    const password = str(form.get("password"))?.replace(/\s+/g, "");
    if (!username || !password) throw new Error("Enter your Apple ID email and the app-specific password.");
    const custom = str(form.get("server"));
    const serverUrl = custom && process.env.NODE_ENV !== "production" ? custom : "https://caldav.icloud.com";
    await connectApple({ serverUrl, username, password, personId: me.id, label: `${me.displayName}'s iCloud` });
  } catch (e) {
    return { error: msg(e) };
  }
  done();
  redirect("/calendar/settings?connected=1");
}

export async function saveSourceAction(form: FormData) {
  await requireEditor();
  const id = str(form.get("id"));
  if (!id) return;
  await calendar.updateSource(id, {
    enabled: form.get("enabled") === "on",
    inFeed: form.get("inFeed") === "on",
    people: form.getAll("people").filter((x): x is string => typeof x === "string" && Boolean(x)),
  });
  if (form.get("target") === "on") await calendar.setTarget(id);
  else {
    const s = (await calendar.sources()).find((x) => x.id === id);
    if (s?.isTarget) await calendar.setTarget(null);
  }
  await syncFamily({ force: true, sourceId: id }).catch(() => undefined);
  done();
}

export async function removeAccountAction(id: string) {
  await requireEditor();
  await calendar.removeAccount(id);
  done();
}

export async function removeSourceAction(id: string) {
  await requireEditor();
  await calendar.removeSource(id);
  done();
}

export async function refreshCalendarsAction(id: string) {
  await requireEditor();
  await refreshCalendars(id);
  done();
}

export async function addLinkAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    await requireEditor();
    const url = str(form.get("url"));
    const name = str(form.get("name")) ?? "Shared calendar";
    if (!url || !/^(webcal|https?):\/\//i.test(url)) throw new Error("Paste a link that starts with webcal:// or https://");
    await calendar.addSources([{ accountId: null, kind: "ics", url, name, color: null, enabled: true, isTarget: false, inFeed: false, people: form.getAll("people").filter((x): x is string => typeof x === "string" && Boolean(x)) }]);
    const s = (await calendar.sources()).find((x) => x.url === url);
    if (s) {
      const r = await syncFamily({ force: true, sourceId: s.id });
      if (r.errors.length) throw new Error(r.errors[0]);
    }
  } catch (e) {
    return { error: msg(e) };
  }
  done();
  return { error: null };
}

export async function resetLinkAction(kind: "feed" | "sitter") {
  await requireEditor();
  await calendar.resetLink(kind);
  done();
}

export async function syncNowAction() {
  await syncFamily({ force: true });
  done();
}
