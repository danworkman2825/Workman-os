import "server-only";
import { createAccount, fetchCalendarObjects, fetchCalendars, getBasicAuthHeaders, type DAVAccount, type DAVCalendar } from "tsdav";

// iCloud speaks CalDAV. With an Apple ID email and an app-specific password we can
// list calendars, read events in a time window, and create, edit and delete events.

export type Creds = { serverUrl: string; username: string; password: string; principalUrl?: string | null; homeUrl?: string | null };
export type RemoteCalendar = { url: string; name: string; color: string | null; ctag: string | null };
export type RemoteObject = { url: string; etag: string | null; data: string };

export class CalendarAuthError extends Error {}

function headers(c: Creds) {
  return getBasicAuthHeaders({ username: c.username, password: c.password });
}

const TIMEOUT = 20000;
const opts = () => ({ signal: AbortSignal.timeout(TIMEOUT) });

function explain(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e);
  if (/401|unauthori[sz]ed|invalid credentials/i.test(msg)) {
    return new CalendarAuthError("Apple didn't accept that Apple ID and app-specific password.");
  }
  if (/abort|timeout/i.test(msg)) return new Error("Apple Calendar took too long to answer. Try again in a minute.");
  return e instanceof Error ? e : new Error(msg);
}

async function account(c: Creds): Promise<DAVAccount> {
  if (c.principalUrl && c.homeUrl) {
    return { accountType: "caldav", serverUrl: c.serverUrl, rootUrl: c.serverUrl, principalUrl: c.principalUrl, homeUrl: c.homeUrl };
  }
  try {
    return await createAccount({ account: { serverUrl: c.serverUrl, accountType: "caldav" }, headers: headers(c), fetchOptions: opts() });
  } catch (e) {
    throw explain(e);
  }
}

function nameOf(cal: DAVCalendar) {
  const n = cal.displayName;
  return (typeof n === "string" && n.trim()) || decodeURIComponent(cal.url.replace(/\/$/, "").split("/").pop() ?? "Calendar");
}

function hasEvents(cal: DAVCalendar) {
  return !cal.components || cal.components.length === 0 || cal.components.map((x) => x.toUpperCase()).includes("VEVENT");
}

/** Sign in and list the event calendars. Also returns the discovered URLs to cache. */
export async function connect(c: Creds) {
  const acct = await account({ ...c, principalUrl: null, homeUrl: null });
  const calendars = await listCalendars({ ...c, principalUrl: acct.principalUrl, homeUrl: acct.homeUrl });
  return { principalUrl: acct.principalUrl ?? null, homeUrl: acct.homeUrl ?? null, calendars };
}

export async function listCalendars(c: Creds): Promise<RemoteCalendar[]> {
  try {
    const acct = await account(c);
    const cals = await fetchCalendars({ account: acct, headers: headers(c), fetchOptions: opts() });
    return cals.filter(hasEvents).map((cal) => ({
      url: cal.url,
      name: nameOf(cal),
      color: typeof cal.calendarColor === "string" ? cal.calendarColor.slice(0, 7) : null,
      ctag: cal.ctag ?? null,
    }));
  } catch (e) {
    throw explain(e);
  }
}

/** Every event resource with something inside [from, to). */
export async function fetchWindow(c: Creds, calendarUrl: string, from: Date, to: Date): Promise<RemoteObject[]> {
  try {
    const objs = await fetchCalendarObjects({
      calendar: { url: calendarUrl },
      timeRange: { start: from.toISOString(), end: to.toISOString() },
      headers: headers(c),
      fetchOptions: opts(),
    });
    return objs.filter((o) => typeof o.data === "string" && o.data.includes("BEGIN:VEVENT")).map((o) => ({ url: o.url, etag: o.etag ?? null, data: o.data as string }));
  } catch (e) {
    throw explain(e);
  }
}

async function http(c: Creds, url: string, init: RequestInit) {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...headers(c), ...(init.headers as Record<string, string>) }, redirect: "follow", ...opts() });
  } catch (e) {
    throw explain(e);
  }
  if (res.status === 401) throw new CalendarAuthError("Apple didn't accept the saved app-specific password. Reconnect it in Calendar settings.");
  return res;
}

export async function getObject(c: Creds, url: string): Promise<RemoteObject> {
  const res = await http(c, url, { method: "GET" });
  if (!res.ok) throw new Error(res.status === 404 ? "That event is gone from Apple Calendar." : `Apple Calendar answered ${res.status}.`);
  return { url, etag: res.headers.get("etag"), data: await res.text() };
}

/** Create (etag null) or replace (etag given) an event resource. */
export async function putObject(c: Creds, url: string, ics: string, etag: string | null): Promise<void> {
  const res = await http(c, url, {
    method: "PUT",
    body: ics,
    headers: { "content-type": "text/calendar; charset=utf-8", ...(etag ? { "if-match": etag } : { "if-none-match": "*" }) },
  });
  if (res.status === 412) throw new Error("Someone changed this event in Apple Calendar a moment ago. Refresh and try again.");
  if (res.status === 403) throw new Error("Apple won't let Workman change that calendar (it's read-only or shared to you).");
  if (!res.ok) throw new Error(`Apple Calendar answered ${res.status}.`);
}

export async function deleteObject(c: Creds, url: string, etag: string | null): Promise<void> {
  const res = await http(c, url, { method: "DELETE", headers: etag ? { "if-match": etag } : {} });
  if (res.status === 412) throw new Error("Someone changed this event in Apple Calendar a moment ago. Refresh and try again.");
  if (!res.ok && res.status !== 404) throw new Error(`Apple Calendar answered ${res.status}.`);
}

export function objectUrl(calendarUrl: string, uid: string) {
  return `${calendarUrl.replace(/\/?$/, "/")}${encodeURIComponent(uid)}.ics`;
}

/** A public calendar link (webcal:// or https://) */
export async function fetchFeed(url: string): Promise<string> {
  const res = await fetch(url.replace(/^webcal:/i, "https:"), { redirect: "follow", ...opts() });
  if (!res.ok) throw new Error(`That calendar link answered ${res.status}.`);
  const text = await res.text();
  if (!text.includes("BEGIN:VCALENDAR")) throw new Error("That link isn't a calendar feed.");
  return text;
}
