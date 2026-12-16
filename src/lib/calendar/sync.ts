import "server-only";
import { randomUUID } from "node:crypto";
import { store } from "../store";
import { CalendarAuthError, connect, deleteObject, fetchFeed, fetchWindow, getObject, listCalendars, objectUrl, putObject, type Creds } from "./caldav";
import { unseal } from "./crypto";
import { calendar, splitId } from "./data";
import { editEventIcs, newEventIcs, occurrences, skipOccurrenceIcs, type EventInput } from "./ics";
import { peopleInText } from "./people";
import { denverDay, denverToDate } from "./time";
import { personalCalendars } from "./routing";
import type { AccountSecret, CalEvent, CalSource, RemoteRow, SyncTarget } from "./types";

/** How far back and ahead Workman keeps a copy of Apple's events. */
export function syncWindow(now = new Date()) {
  return { from: new Date(now.getTime() - 45 * 86400000), to: new Date(now.getTime() + 300 * 86400000) };
}

const STALE_MS = 3 * 60 * 1000; // check Apple at most every 3 minutes

function creds(a: AccountSecret): Creds {
  return { serverUrl: a.serverUrl, username: a.username, password: unseal(a.secretEnc), principalUrl: a.principalUrl, homeUrl: a.homeUrl };
}

async function inferer() {
  const people = await store.people();
  return (title: string) => peopleInText(title, people);
}

export type SyncResult = { checked: number; updated: number; errors: string[] };

async function pull(t: SyncTarget, c: Creds | null, ctag: string | null, infer: (t: string) => string[]) {
  const { from, to } = syncWindow();
  const rows: RemoteRow[] = [];
  if (t.kind === "caldav" && c) {
    for (const o of await fetchWindow(c, t.url, from, to)) {
      try {
        rows.push(...occurrences(o.data, { href: o.url, etag: o.etag, from, to, inferPeople: infer, defaultPeople: t.people }));
      } catch {
        // one unreadable event must not stop the rest
      }
    }
  } else {
    const ics = await fetchFeed(t.url);
    rows.push(...occurrences(ics, { href: null, etag: null, from, to, inferPeople: infer, defaultPeople: t.people }));
  }
  await calendar.applySync(t.sourceId, rows, ctag, from, to);
}

/** Bring Workman up to date with Apple. Safe to call often: it skips calendars that haven't changed. */
export async function syncFamily(opts: { force?: boolean; sourceId?: string } = {}): Promise<SyncResult> {
  const result: SyncResult = { checked: 0, updated: 0, errors: [] };
  let targets: SyncTarget[];
  try {
    targets = await calendar.syncTargets();
  } catch {
    return result; // not allowed to sync (a kid's phone) or no tables yet
  }
  if (opts.sourceId) targets = targets.filter((t) => t.sourceId === opts.sourceId);
  const now = Date.now();
  const due = targets.filter((t) => opts.force || !t.lastSyncedAt || now - Date.parse(t.lastSyncedAt) > STALE_MS);
  if (!due.length) return result;
  const infer = await inferer();

  // One calendar list per Apple ID tells us which calendars changed (ctag).
  const byAccount = new Map<string, SyncTarget[]>();
  for (const t of due) if (t.account) byAccount.set(t.account.accountId, [...(byAccount.get(t.account.accountId) ?? []), t]);

  await Promise.all([
    ...[...byAccount.values()].map(async (list) => {
      const acct = list[0].account!;
      let c: Creds;
      let tags: Map<string, string | null>;
      try {
        c = creds(acct);
        const cals = await listCalendars(c);
        tags = new Map(cals.map((x) => [x.url, x.ctag]));
        await calendar.setAccountStatus(acct.accountId, null);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Couldn't reach Apple Calendar.";
        result.errors.push(msg);
        if (e instanceof CalendarAuthError) await calendar.setAccountStatus(acct.accountId, msg);
        await Promise.all(list.map((t) => calendar.markSource(t.sourceId, msg)));
        return;
      }
      for (const t of list) {
        result.checked++;
        const remote = [...tags.entries()].find(([u]) => sameUrl(u, t.url));
        if (!remote) {
          await calendar.markSource(t.sourceId, "This calendar is gone from Apple Calendar.");
          continue;
        }
        // ctag changes whenever anything in the calendar changes; the day stamp moves the window daily.
        const ctag = remote[1] ? `${remote[1]}|${denverDay(new Date())}` : null;
        if (!opts.force && ctag && ctag === t.ctag) {
          await calendar.markSource(t.sourceId, null);
          continue;
        }
        try {
          await pull(t, c, ctag, infer);
          result.updated++;
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Sync failed.";
          result.errors.push(`${t.name}: ${msg}`);
          await calendar.markSource(t.sourceId, msg);
        }
      }
    }),
    ...due.filter((t) => t.kind === "ics").map(async (t) => {
      result.checked++;
      if (!opts.force && t.lastSyncedAt && now - Date.parse(t.lastSyncedAt) < 15 * 60 * 1000) return;
      try {
        await pull(t, null, null, infer);
        result.updated++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Couldn't read that calendar link.";
        result.errors.push(`${t.name}: ${msg}`);
        await calendar.markSource(t.sourceId, msg);
      }
    }),
  ]);
  return result;
}

function sameUrl(a: string, b: string) {
  const n = (u: string) => {
    try { const x = new URL(u, "https://x"); return decodeURIComponent(x.pathname).replace(/\/$/, ""); } catch { return u.replace(/\/$/, ""); }
  };
  return n(a) === n(b);
}

// ---------- Connecting an Apple ID ----------
export async function connectApple(input: { serverUrl: string; username: string; password: string; personId: string | null; label: string }) {
  const found = await connect({ serverUrl: input.serverUrl, username: input.username, password: input.password });
  const { seal } = await import("./crypto");
  const accountId = await calendar.saveAccount({
    personId: input.personId, label: input.label, serverUrl: input.serverUrl, username: input.username,
    secretEnc: seal(input.password), principalUrl: found.principalUrl, homeUrl: found.homeUrl,
  });
  const existing = await calendar.sources();
  const hasTarget = existing.some((s) => s.isTarget);
  const people = await store.people();
  // Suggest the shared family calendar as the place new events go.
  const family = found.calendars.find((c) => /family|workman|home/i.test(c.name));
  await calendar.addSources(found.calendars.map((c) => {
    // A calendar named for someone ("Rocky") is theirs; anything else is the connecting parent's.
    const own = personalCalendars([{ id: c.url, kind: "caldav", enabled: true, name: c.name } as CalSource], people);
    const ownerId = [...own.keys()][0];
    return {
      accountId, kind: "caldav" as const, url: c.url, name: c.name, color: c.color,
      enabled: true,
      isTarget: !hasTarget && c === (family ?? null),
      inFeed: c === family || Boolean(ownerId),
      people: ownerId ? [ownerId] : input.personId && c !== family ? [input.personId] : [],
    };
  }));
  await syncFamily({ force: true });
  return { accountId, calendars: found.calendars.length };
}

/** Find calendars added in Apple since connecting. */
export async function refreshCalendars(accountId: string) {
  const a = await calendar.accountSecret(accountId);
  if (!a) throw new Error("Account not found");
  const accounts = await calendar.accounts();
  const owner = accounts.find((x) => x.id === accountId)?.personId ?? null;
  const cals = await listCalendars(creds(a));
  const people = await store.people();
  await calendar.addSources(cals.map((c) => {
    const ownerId = [...personalCalendars([{ id: c.url, kind: "caldav", enabled: true, name: c.name } as CalSource], people).keys()][0];
    return { accountId, kind: "caldav" as const, url: c.url, name: c.name, color: c.color, enabled: true, isTarget: false, inFeed: Boolean(ownerId), people: ownerId ? [ownerId] : owner ? [owner] : [] };
  }));
  await syncFamily({ force: true });
}

// ---------- Writing events ----------
async function sourceCreds(sourceId: string) {
  const sources = await calendar.sources();
  const s = sources.find((x) => x.id === sourceId);
  if (!s) throw new Error("That calendar isn't connected anymore.");
  if (s.kind !== "caldav" || !s.accountId) throw new Error(`${s.name} is a read-only link. Change it in Apple Calendar.`);
  const a = await calendar.accountSecret(s.accountId);
  if (!a) throw new Error("That Apple ID isn't connected anymore.");
  return { source: s, c: creds(a) };
}

function instants(x: EventInput) {
  const start = x.allDay ? denverToDate(x.day) : denverToDate(x.day, x.startTime ?? "00:00");
  let end: Date;
  if (x.allDay) {
    end = denverToDate(x.endDay < x.day ? x.day : x.endDay);
    end = new Date(end.getTime() + 86400000);
    end = denverToDate(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date(end.getTime() + 3600000)));
  } else {
    end = denverToDate(x.endDay, x.endTime ?? x.startTime ?? "00:00");
    if (end <= start) end = new Date(start.getTime() + 3600000);
  }
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Add an event. With an Apple calendar chosen, it goes there (and syncs back); otherwise it stays in Workman. */
export async function createEvent(x: EventInput, sourceId: string | null): Promise<{ id: string | null; where: string }> {
  if (sourceId) {
    const { source, c } = await sourceCreds(sourceId);
    const uid = `${randomUUID().toUpperCase()}`;
    await putObject(c, objectUrl(source.url, uid), newEventIcs(uid, x), null);
    await syncFamily({ force: true, sourceId });
    const { from, to } = { from: new Date(Date.now() - 400 * 86400000), to: new Date(Date.now() + 800 * 86400000) };
    const made = (await calendar.events(from.toISOString(), to.toISOString())).find((e) => e.uid === uid);
    return { id: made?.id ?? null, where: source.name };
  }
  const t = instants(x);
  const id = await calendar.addLocal({ title: x.title, notes: x.notes, location: x.location, start: t.start, end: t.end, allDay: x.allDay, people: x.people, rrule: x.rrule ?? null });
  return { id, where: "Workman" };
}

export async function updateEvent(ev: CalEvent, x: EventInput): Promise<void> {
  if (ev.sourceId) {
    if (!ev.href) throw new Error("This event can't be edited from Workman.");
    const { c } = await sourceCreds(ev.sourceId);
    const cur = await getObject(c, ev.href);
    await putObject(c, ev.href, editEventIcs(cur.data, ev.uid, ev.start, x), cur.etag);
    await syncFamily({ force: true, sourceId: ev.sourceId });
    return;
  }
  const { rowId } = splitId(ev.id);
  const base = await calendar.event(rowId);
  if (!base) throw new Error("Event not found");
  let t = instants(x);
  if (base.rrule && ev.recurrenceId) {
    // keep the series start; move it by the same number of days this occurrence moved
    const shift = Date.parse(t.start) - Date.parse(ev.start);
    const len = Date.parse(t.end) - Date.parse(t.start);
    const s = new Date(Date.parse(base.start) + Math.round(shift / 86400000) * 86400000);
    const { denverDay, denverToDate: d2 } = await import("./time");
    const start = x.allDay ? d2(denverDay(s)) : d2(denverDay(s), x.startTime ?? "00:00");
    t = { start: start.toISOString(), end: new Date(start.getTime() + len).toISOString() };
  }
  await calendar.updateLocal(rowId, { title: x.title, notes: x.notes, location: x.location, start: t.start, end: t.end, allDay: x.allDay, people: x.people, rrule: x.rrule === undefined ? base.rrule : x.rrule });
}

export async function deleteEvent(ev: CalEvent, scope: "one" | "all"): Promise<void> {
  if (ev.sourceId) {
    if (!ev.href) throw new Error("This event can't be deleted from Workman.");
    const { c } = await sourceCreds(ev.sourceId);
    const cur = await getObject(c, ev.href);
    if (ev.recurring && scope === "one" && ev.recurrenceId) {
      await putObject(c, ev.href, skipOccurrenceIcs(cur.data, ev.uid, ev.recurrenceId), cur.etag);
    } else {
      await deleteObject(c, ev.href, cur.etag);
    }
    await syncFamily({ force: true, sourceId: ev.sourceId });
    return;
  }
  const { rowId, rid } = splitId(ev.id);
  if (rid && scope === "one") await calendar.skipLocal(rowId, rid);
  else await calendar.removeLocal(rowId);
}
