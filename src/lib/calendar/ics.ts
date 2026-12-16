import ICAL from "ical.js";
import { TZ } from "../dates";
import type { RemoteRow } from "./types";
import { denverDay, denverToDate } from "./time";

export const DENVER_VTIMEZONE = [
  "BEGIN:VTIMEZONE", "TZID:America/Denver",
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:-0700", "TZOFFSETTO:-0600", "TZNAME:MDT", "DTSTART:19700308T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:-0600", "TZOFFSETTO:-0700", "TZNAME:MST", "DTSTART:19701101T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "END:STANDARD",
  "END:VTIMEZONE",
].join("\r\n");

let denverReady = false;
function denverZone(): ICAL.Timezone {
  if (!denverReady) {
    ICAL.TimezoneService.register(new ICAL.Component(ICAL.parse(DENVER_VTIMEZONE)));
    denverReady = true;
  }
  return ICAL.TimezoneService.get(TZ) as ICAL.Timezone;
}

function registerZones(cal: ICAL.Component) {
  denverZone();
  for (const vtz of cal.getAllSubcomponents("vtimezone")) {
    const id = vtz.getFirstPropertyValue("tzid");
    if (typeof id === "string" && !ICAL.TimezoneService.has(id)) {
      try { ICAL.TimezoneService.register(vtz); } catch { /* bad zone data: treated as Denver below */ }
    }
  }
}

function isFloating(t: ICAL.Time) {
  const z = t.zone as ICAL.Timezone | undefined | null;
  return !z || z.tzid === "floating" || (z === ICAL.Timezone.localTimezone);
}

/** An ICAL.Time as an instant. All-day dates and floating times are read as Denver wall clock. */
export function toInstant(t: ICAL.Time): Date {
  const day = `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
  if (t.isDate) return denverToDate(day);
  if (isFloating(t)) return denverToDate(day, `${t.hour}:${t.minute}:${t.second}`);
  return t.toJSDate();
}

const PEOPLE_PROP = "x-workman-people";

type ParseOpts = { href: string | null; etag: string | null; from: Date; to: Date; inferPeople: (title: string) => string[]; defaultPeople: string[] };

/** One calendar resource (or a whole .ics feed) → the occurrences inside the window. */
export function occurrences(ics: string, o: ParseOpts): RemoteRow[] {
  const cal = new ICAL.Component(ICAL.parse(ics));
  registerZones(cal);
  const vevents = cal.getAllSubcomponents("vevent");
  const byUid = new Map<string, { master?: ICAL.Component; ex: ICAL.Component[] }>();
  for (const v of vevents) {
    const uid = String(v.getFirstPropertyValue("uid") ?? "");
    const g = byUid.get(uid) ?? { ex: [] };
    if (v.hasProperty("recurrence-id")) g.ex.push(v);
    else g.master = v;
    byUid.set(uid, g);
  }
  const rows: RemoteRow[] = [];
  const row = (ev: ICAL.Event, start: ICAL.Time, end: ICAL.Time | null, rid: string, recurring: boolean) => {
    const s = toInstant(start);
    let e = end ? toInstant(end) : null;
    if (e && e <= s && !start.isDate) e = null;
    const endEdge = e ?? new Date(s.getTime() + (start.isDate ? 86400000 : 1));
    if (endEdge <= o.from || s >= o.to) return;
    const title = (ev.summary || "Busy").trim();
    const prop = ev.component.getFirstProperty(PEOPLE_PROP);
    const raw = prop ? prop.getValues().map(String).join(",") : "";
    const tagged = raw ? raw.split(/[\s,;\\]+/).filter(Boolean) : null;
    const people = tagged ?? [...new Set([...o.inferPeople(title), ...o.defaultPeople])];
    rows.push({
      uid: ev.uid || `${o.href ?? "x"}#${title}`,
      recurrence_id: rid,
      title,
      detail: ev.description?.trim() || null,
      location: ev.location?.trim() || null,
      starts_at: s.toISOString(),
      ends_at: e ? e.toISOString() : null,
      all_day: start.isDate,
      people,
      href: o.href,
      etag: o.etag,
      recurring,
    });
  };

  for (const [, g] of byUid) {
    if (!g.master) {
      for (const x of g.ex) { const ev = new ICAL.Event(x); row(ev, ev.startDate, ev.endDate, ev.recurrenceId.toString(), true); }
      continue;
    }
    const ev = new ICAL.Event(g.master);
    if (String(g.master.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") continue;
    if (!ev.isRecurring()) { row(ev, ev.startDate, ev.endDate, "", false); continue; }
    for (const x of g.ex) { try { ev.relateException(x); } catch { /* ignore broken exception */ } }
    const it = ev.iterator();
    let next: ICAL.Time | null;
    let guard = 0;
    while ((next = it.next()) && guard++ < 5000) {
      if (toInstant(next) >= o.to) break;
      const d = ev.getOccurrenceDetails(next);
      if (String(d.item.component.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") continue;
      row(d.item, d.startDate, d.endDate, d.recurrenceId.toString(), true);
    }
  }
  return rows;
}

// ---------- Writing ----------
export type EventInput = {
  title: string;
  notes: string | null;
  location: string | null;
  day: string; // YYYY-MM-DD (Denver)
  startTime: string | null; // HH:MM, null when all day
  endDay: string;
  endTime: string | null;
  allDay: boolean;
  people: string[];
  rrule: string | null | undefined; // undefined = keep what's there
};

function denverTime(day: string, hm: string | null, isDate: boolean): ICAL.Time {
  const [y, m, d] = day.split("-").map(Number);
  if (isDate) return new ICAL.Time({ year: y, month: m, day: d, isDate: true }, undefined as unknown as ICAL.Timezone);
  const [hh, mm] = (hm ?? "00:00").split(":").map(Number);
  return new ICAL.Time({ year: y, month: m, day: d, hour: hh, minute: mm, second: 0, isDate: false }, denverZone());
}

function setTimeProp(v: ICAL.Component, name: "dtstart" | "dtend", t: ICAL.Time) {
  v.removeAllProperties(name);
  const p = new ICAL.Property(name, v);
  p.setValue(t);
  if (!t.isDate) p.setParameter("tzid", TZ);
  v.addProperty(p);
}

function stamp(v: ICAL.Component) {
  const now = ICAL.Time.fromJSDate(new Date(), true);
  for (const n of ["dtstamp", "last-modified"]) v.updatePropertyWithValue(n, now);
  const seq = Number(v.getFirstPropertyValue("sequence") ?? 0);
  v.updatePropertyWithValue("sequence", seq + 1);
}

function setText(v: ICAL.Component, name: string, value: string | null) {
  if (value) v.updatePropertyWithValue(name, value);
  else v.removeAllProperties(name);
}

function applyFields(v: ICAL.Component, x: EventInput) {
  setText(v, "summary", x.title);
  setText(v, "location", x.location);
  setText(v, "description", x.notes);
  setText(v, PEOPLE_PROP, x.people.length ? x.people.join(" ") : null); // spaces: servers escape commas
}

function endFor(x: EventInput) {
  if (x.allDay) {
    // DTEND is exclusive for all-day events.
    const d = new Date(`${x.endDay < x.day ? x.day : x.endDay}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return denverTime(d.toISOString().slice(0, 10), null, true);
  }
  return denverTime(x.endDay, x.endTime ?? x.startTime, false);
}

function wrap(v: ICAL.Component, withTz: boolean) {
  const cal = new ICAL.Component(["vcalendar", [], []]);
  cal.updatePropertyWithValue("prodid", "-//Workman OS//Family Calendar//EN");
  cal.updatePropertyWithValue("version", "2.0");
  cal.updatePropertyWithValue("calscale", "GREGORIAN");
  if (withTz) cal.addSubcomponent(new ICAL.Component(ICAL.parse(DENVER_VTIMEZONE)));
  cal.addSubcomponent(v);
  return cal;
}

export function newEventIcs(uid: string, x: EventInput): string {
  const v = new ICAL.Component("vevent");
  v.updatePropertyWithValue("uid", uid);
  setTimeProp(v, "dtstart", denverTime(x.day, x.startTime, x.allDay));
  setTimeProp(v, "dtend", endFor(x));
  applyFields(v, x);
  if (x.rrule) v.updatePropertyWithValue("rrule", ICAL.Recur.fromString(x.rrule));
  v.updatePropertyWithValue("created", ICAL.Time.fromJSDate(new Date(), true));
  stamp(v);
  return wrap(v, !x.allDay).toString();
}

function master(cal: ICAL.Component, uid: string | null) {
  const all = cal.getAllSubcomponents("vevent");
  return all.find((v) => !v.hasProperty("recurrence-id") && (!uid || v.getFirstPropertyValue("uid") === uid)) ?? all[0];
}

function ensureDenver(cal: ICAL.Component) {
  denverZone();
  const has = cal.getAllSubcomponents("vtimezone").some((z) => z.getFirstPropertyValue("tzid") === TZ);
  if (!has) {
    const tz = new ICAL.Component(ICAL.parse(DENVER_VTIMEZONE));
    const evs = cal.getAllSubcomponents("vevent");
    evs.forEach((e) => cal.removeSubcomponent(e));
    cal.addSubcomponent(tz);
    evs.forEach((e) => cal.addSubcomponent(e));
  }
}

/**
 * Edit an existing resource. For a repeating event the change applies to the whole series:
 * the series moves by however far this occurrence moved.
 */
export function editEventIcs(ics: string, uid: string | null, occurrenceStartISO: string, x: EventInput): string {
  const cal = new ICAL.Component(ICAL.parse(ics));
  registerZones(cal);
  const v = master(cal, uid);
  if (!v) throw new Error("Event not found in calendar data");
  const ev = new ICAL.Event(v);
  applyFields(v, x);
  const newStart = denverTime(x.day, x.startTime, x.allDay);
  const newEnd = endFor(x);
  if (ev.isRecurring()) {
    // Move the series by as many days as this occurrence moved, at the clock time typed.
    const dayShift = Math.round((Date.parse(`${x.day}T12:00:00Z`) - Date.parse(`${denverDay(occurrenceStartISO)}T12:00:00Z`)) / 86400000);
    const first = new Date(`${denverDay(toInstant(ev.startDate))}T12:00:00Z`);
    first.setUTCDate(first.getUTCDate() + dayShift);
    const firstDay = first.toISOString().slice(0, 10);
    const lenDays = Math.round((Date.parse(`${x.endDay}T12:00:00Z`) - Date.parse(`${x.day}T12:00:00Z`)) / 86400000);
    const endDay = new Date(`${firstDay}T12:00:00Z`);
    endDay.setUTCDate(endDay.getUTCDate() + Math.max(0, lenDays));
    const sub = { ...x, day: firstDay, endDay: endDay.toISOString().slice(0, 10) };
    setTimeProp(v, "dtstart", denverTime(sub.day, sub.startTime, sub.allDay));
    setTimeProp(v, "dtend", endFor(sub));
  } else {
    setTimeProp(v, "dtstart", newStart);
    setTimeProp(v, "dtend", newEnd);
  }
  v.removeAllProperties("duration");
  if (x.rrule !== undefined) {
    v.removeAllProperties("rrule");
    if (x.rrule) v.updatePropertyWithValue("rrule", ICAL.Recur.fromString(x.rrule));
    if (!x.rrule) for (const e of cal.getAllSubcomponents("vevent").filter((e) => e.hasProperty("recurrence-id"))) cal.removeSubcomponent(e);
  }
  stamp(v);
  if (!x.allDay) ensureDenver(cal);
  return cal.toString();
}

export function hm(d: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).format(d);
}

function addExdate(v: ICAL.Component, recurrenceId: string) {
  const start = new ICAL.Event(v).startDate;
  const t = recurrenceId.includes("T") ? ICAL.Time.fromDateTimeString(recurrenceId.replace("Z", "")) : ICAL.Time.fromDateString(recurrenceId);
  if (!t.isDate && start.zone) t.zone = start.zone;
  if (recurrenceId.endsWith("Z")) t.zone = ICAL.Timezone.utcTimezone;
  const p = new ICAL.Property("exdate", v);
  p.setValue(t);
  const tzid = (t.zone as ICAL.Timezone | undefined)?.tzid;
  if (!t.isDate && tzid && tzid !== "UTC" && tzid !== "floating") p.setParameter("tzid", tzid);
  v.addProperty(p);
}

/** Skip one occurrence of a repeating event (EXDATE), dropping any edited copy of it. */
export function skipOccurrenceIcs(ics: string, uid: string | null, recurrenceId: string): string {
  const cal = new ICAL.Component(ICAL.parse(ics));
  registerZones(cal);
  const v = master(cal, uid);
  if (!v) throw new Error("Event not found in calendar data");
  addExdate(v, recurrenceId);
  for (const e of cal.getAllSubcomponents("vevent")) {
    const rid = e.getFirstPropertyValue("recurrence-id") as ICAL.Time | null;
    if (rid && rid.toString() === recurrenceId) cal.removeSubcomponent(e);
  }
  stamp(v);
  return cal.toString();
}

// ---------- Feed (Workman → every iPhone) ----------
export type FeedRow = {
  id: string; title: string; detail: string | null; location: string | null; starts_at: string; ends_at: string | null;
  all_day: boolean; people: string[]; uid: string | null; recurrence_id: string; rrule: string | null; exdates: string[]; updated_at: string;
};

export function feedIcs(name: string, rows: FeedRow[], who: (ids: string[]) => string): string {
  const cal = new ICAL.Component(["vcalendar", [], []]);
  cal.updatePropertyWithValue("prodid", "-//Workman OS//Family Calendar//EN");
  cal.updatePropertyWithValue("version", "2.0");
  cal.updatePropertyWithValue("calscale", "GREGORIAN");
  cal.updatePropertyWithValue("method", "PUBLISH");
  cal.updatePropertyWithValue("x-wr-calname", name);
  cal.updatePropertyWithValue("x-wr-timezone", TZ);
  cal.updatePropertyWithValue("x-published-ttl", "PT15M");
  const ri = new ICAL.Property("refresh-interval", cal);
  ri.setValue(ICAL.Duration.fromString("PT15M"));
  cal.addProperty(ri);
  cal.addSubcomponent(new ICAL.Component(ICAL.parse(DENVER_VTIMEZONE)));
  for (const r of rows) {
    const v = new ICAL.Component("vevent");
    v.updatePropertyWithValue("uid", `${r.id}${r.recurrence_id ? "-" + r.recurrence_id.replace(/[^0-9A-Za-z]/g, "") : ""}@workman-os`);
    const s = new Date(r.starts_at);
    const e = r.ends_at ? new Date(r.ends_at) : null;
    if (r.all_day) {
      const sd = denverDay(s);
      setTimeProp(v, "dtstart", denverTime(sd, null, true));
      const endDay = e ? denverDay(new Date(e.getTime() - 1)) : sd;
      const d = new Date(`${endDay < sd ? sd : endDay}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      setTimeProp(v, "dtend", denverTime(d.toISOString().slice(0, 10), null, true));
    } else {
      setTimeProp(v, "dtstart", denverTime(denverDay(s), hm(s), false));
      const end = e ?? new Date(s.getTime() + 3600000);
      setTimeProp(v, "dtend", denverTime(denverDay(end), hm(end), false));
    }
    v.updatePropertyWithValue("summary", r.title);
    if (r.location) v.updatePropertyWithValue("location", r.location);
    const names = who(r.people);
    const desc = [names ? `Who: ${names}` : "", r.detail ?? ""].filter(Boolean).join("\n");
    if (desc) v.updatePropertyWithValue("description", desc);
    if (r.rrule) {
      v.updatePropertyWithValue("rrule", ICAL.Recur.fromString(r.rrule));
      for (const x of r.exdates) addExdate(v, x);
    }
    v.updatePropertyWithValue("dtstamp", ICAL.Time.fromJSDate(new Date(r.updated_at), true));
    cal.addSubcomponent(v);
  }
  return cal.toString();
}

/** Workman-only repeating event → its occurrences in the window. */
export function expandLocal(
  r: { id: string; title: string; start: string; end: string | null; allDay: boolean; rrule: string | null; exdates: string[]; people: string[] },
  from: Date,
  to: Date,
): RemoteRow[] {
  const s = new Date(r.start);
  const e = r.end ? new Date(r.end) : new Date(s.getTime() + 3600000);
  const day = denverDay(s);
  const endDay = r.allDay ? denverDay(new Date(e.getTime() - 1)) : denverDay(e);
  const ics = newEventIcs(r.id, { title: r.title, notes: null, location: null, day, startTime: r.allDay ? null : hm(s), endDay, endTime: r.allDay ? null : hm(e), allDay: r.allDay, people: r.people, rrule: r.rrule });
  const cal = new ICAL.Component(ICAL.parse(ics));
  const v = cal.getFirstSubcomponent("vevent")!;
  for (const x of r.exdates) addExdate(v, x);
  return occurrences(cal.toString(), { href: null, etag: null, from, to, inferPeople: () => [], defaultPeople: r.people });
}
