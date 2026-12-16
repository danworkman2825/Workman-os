import "server-only";
import { randomUUID } from "node:crypto";
import { SEED_RESPONSIBILITIES } from "../seed";
import { hasSupabase, supabaseServer } from "../supabase";
import type { Part } from "../types";
import { newToken } from "./crypto";
import { expandLocal, type FeedRow } from "./ics";
import type { AccountSecret, CalAccount, CalEvent, CalSource, RemoteRow, SyncTarget } from "./types";

export type LocalInput = {
  title: string; notes: string | null; location: string | null; start: string; end: string | null;
  allDay: boolean; people: string[]; rrule: string | null;
};
export type NewAccount = { personId: string | null; label: string; serverUrl: string; username: string; secretEnc: string; principalUrl: string | null; homeUrl: string | null };
export type NewSource = { accountId: string | null; kind: "caldav" | "ics"; url: string; name: string; color: string | null; enabled: boolean; isTarget: boolean; inFeed: boolean; people: string[]; ctag?: string | null };
export type SourcePatch = Partial<Pick<CalSource, "enabled" | "inFeed" | "people" | "name">>;
export type SitterData = { people: { id: string; name: string; initials: string; role: string }[]; routines: { person_id: string; title: string; part: Part; weekday: number | null }[] };

export interface CalendarData {
  events(fromISO: string, toISO: string): Promise<CalEvent[]>;
  event(id: string): Promise<CalEvent | null>;
  sources(): Promise<CalSource[]>;
  accounts(): Promise<CalAccount[]>;
  addLocal(e: LocalInput): Promise<string>;
  updateLocal(id: string, e: LocalInput): Promise<void>;
  skipLocal(id: string, recurrenceId: string): Promise<void>;
  removeLocal(id: string): Promise<void>;
  syncTargets(): Promise<SyncTarget[]>;
  accountSecret(accountId: string): Promise<AccountSecret | null>;
  applySync(sourceId: string, rows: RemoteRow[], ctag: string | null, from: Date, to: Date): Promise<void>;
  markSource(sourceId: string, error: string | null): Promise<void>;
  saveAccount(a: NewAccount): Promise<string>;
  setAccountStatus(id: string, error: string | null): Promise<void>;
  removeAccount(id: string): Promise<void>;
  addSources(list: NewSource[]): Promise<void>;
  updateSource(id: string, patch: SourcePatch): Promise<void>;
  setTarget(id: string | null): Promise<void>;
  removeSource(id: string): Promise<void>;
  link(kind: "feed" | "sitter"): Promise<string>;
  resetLink(kind: "feed" | "sitter"): Promise<string>;
  feed(token: string): Promise<FeedRow[] | null>;
  sitter(token: string): Promise<SitterData | null>;
}

/** Local repeating events are stored once and expanded per occurrence: id = row~recurrence */
export const occId = (rowId: string, rid: string) => (rid ? `${rowId}~${rid}` : rowId);
export const splitId = (id: string) => {
  const i = id.indexOf("~");
  return i < 0 ? { rowId: id, rid: "" } : { rowId: id.slice(0, i), rid: id.slice(i + 1) };
};

type Row = CalEvent & { exdates: string[]; updatedAt: string };

function expandRows(rows: Row[], from: Date, to: Date): CalEvent[] {
  const out: CalEvent[] = [];
  for (const r of rows) {
    if (!r.rrule || r.sourceId) {
      const end = r.end ? new Date(r.end) : new Date(new Date(r.start).getTime() + (r.allDay ? 86400000 : 1));
      if (end > from && new Date(r.start) < to) out.push(r);
      continue;
    }
    for (const o of expandLocal(r, from, to)) {
      out.push({ ...r, id: occId(r.id, o.recurrence_id), start: o.starts_at, end: o.ends_at, recurrenceId: o.recurrence_id, recurring: true });
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || Number(b.allDay) - Number(a.allDay));
}

function findOcc(rows: Row[], id: string): CalEvent | null {
  const { rowId, rid } = splitId(id);
  const r = rows.find((x) => x.id === rowId);
  if (!r) return null;
  if (!rid) return r;
  const day = rid.slice(0, 10);
  const from = new Date(`${day}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(from.getTime() + 3 * 86400000);
  return expandRows([r], from, to).find((e) => e.id === id) ?? null;
}

// ---------- Demo (server memory) ----------
type Demo = { rows: Row[]; sources: CalSource[]; accounts: (CalAccount & { secretEnc: string; principalUrl: string | null; homeUrl: string | null })[]; links: Map<string, string> };
const g = globalThis as unknown as { __wosCal?: Demo };
function seed(): Demo {
  const base = new Date();
  const at = (days: number, h: number, m = 0) => {
    const d = new Date(base.getTime() + days * 86400000);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(d);
    // demo times are Denver wall clock, MST
    return new Date(`${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-07:00`).toISOString();
  };
  const ev = (id: string, title: string, d: number, h: number, m: number, mins: number, people: string[], location: string | null = null, notes: string | null = null, rrule: string | null = null): Row => ({
    id, title, notes, location, start: at(d, h, m), end: new Date(new Date(at(d, h, m)).getTime() + mins * 60000).toISOString(), allDay: false, people,
    sourceId: null, uid: null, recurrenceId: "", href: null, etag: null, recurring: Boolean(rrule), rrule, exdates: [], updatedAt: new Date().toISOString(),
  });
  return {
    rows: [
      ev("e1", "Rocky to soccer", 0, 17, 30, 75, ["rocky", "dad"], "Fireside Fields", "Dad drives. Shin guards are in the garage."),
      ev("e2", "Family dinner", 0, 18, 45, 60, [], null, null),
      ev("e3", "Goldie tumbling", 1, 16, 0, 60, ["goldie", "mom"], "Airborne Gym"),
      ev("e4", "Scripture and prayer", 0, 20, 0, 20, [], null, "Goldie picks the song.", "FREQ=DAILY"),
      ev("e5", "Leo lifting", 1, 6, 0, 60, ["leo"], "School weight room", null, "FREQ=WEEKLY;BYDAY=MO,WE,FR"),
      ev("e6", "Grandparents babysit", 3, 17, 0, 300, ["grandparents", "rome", "goldie", "rocky"], "Home", "Bedtime routine is on the sitter page."),
      { ...ev("e7", "Christmas break", 5, 0, 0, 0, ["leo", "rocky", "goldie"]), allDay: true, start: new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date(base.getTime() + 5 * 86400000))}T07:00:00Z`).toISOString(), end: new Date(new Date(base.getTime() + 19 * 86400000).setUTCHours(7, 0, 0, 0)).toISOString() },
      ev("e8", "Date night", 2, 19, 0, 150, ["dad", "mom"], "Downtown"),
    ],
    sources: [],
    accounts: [],
    links: new Map(),
  };
}
const demo = (g.__wosCal ??= seed());

const demoData: CalendarData = {
  async events(from, to) { return expandRows(demo.rows.filter((r) => !r.sourceId || demo.sources.find((s) => s.id === r.sourceId)?.enabled), new Date(from), new Date(to)); },
  async event(id) { return findOcc(demo.rows, id); },
  async sources() { return demo.sources; },
  async accounts() { return demo.accounts.map(({ id, personId, label, serverUrl, username, status, lastError }) => ({ id, personId, label, serverUrl, username, status, lastError })); },
  async addLocal(e) {
    const id = `e${Date.now()}`;
    demo.rows.push({ id, title: e.title, notes: e.notes, location: e.location, start: e.start, end: e.end, allDay: e.allDay, people: e.people, sourceId: null, uid: null, recurrenceId: "", href: null, etag: null, recurring: Boolean(e.rrule), rrule: e.rrule, exdates: [], updatedAt: new Date().toISOString() });
    return id;
  },
  async updateLocal(id, e) {
    const r = demo.rows.find((x) => x.id === id && !x.sourceId);
    if (r) Object.assign(r, { ...e, recurring: Boolean(e.rrule), updatedAt: new Date().toISOString() });
  },
  async skipLocal(id, rid) { const r = demo.rows.find((x) => x.id === id); if (r) r.exdates.push(rid); },
  async removeLocal(id) { demo.rows = demo.rows.filter((x) => x.id !== id); },
  async syncTargets() {
    return demo.sources.filter((s) => s.enabled).map((s) => {
      const a = demo.accounts.find((x) => x.id === s.accountId);
      return { sourceId: s.id, kind: s.kind, url: s.url, name: s.name, people: s.people, ctag: s.ctag, lastSyncedAt: s.lastSyncedAt,
        account: a ? { accountId: a.id, serverUrl: a.serverUrl, username: a.username, secretEnc: a.secretEnc, principalUrl: a.principalUrl, homeUrl: a.homeUrl } : null };
    });
  },
  async accountSecret(id) {
    const a = demo.accounts.find((x) => x.id === id);
    return a ? { accountId: a.id, serverUrl: a.serverUrl, username: a.username, secretEnc: a.secretEnc, principalUrl: a.principalUrl, homeUrl: a.homeUrl } : null;
  },
  async applySync(sourceId, rows, ctag, from, to) {
    const key = (u: string | null, r: string) => `${u}|${r}`;
    const seen = new Set(rows.map((r) => key(r.uid, r.recurrence_id)));
    demo.rows = demo.rows.filter((r) => r.sourceId !== sourceId || seen.has(key(r.uid, r.recurrenceId)) || new Date(r.start) < from || new Date(r.start) >= to);
    for (const r of rows) {
      const cur = demo.rows.find((x) => x.sourceId === sourceId && x.uid === r.uid && x.recurrenceId === r.recurrence_id);
      const v = { title: r.title, notes: r.detail, location: r.location, start: r.starts_at, end: r.ends_at, allDay: r.all_day, people: r.people, href: r.href, etag: r.etag, recurring: r.recurring, updatedAt: new Date().toISOString() };
      if (cur) Object.assign(cur, v);
      else demo.rows.push({ ...v, id: randomUUID(), sourceId, uid: r.uid, recurrenceId: r.recurrence_id, rrule: null, exdates: [] });
    }
    const s = demo.sources.find((x) => x.id === sourceId);
    if (s) Object.assign(s, { ctag, lastSyncedAt: new Date().toISOString(), lastError: null });
  },
  async markSource(id, error) { const s = demo.sources.find((x) => x.id === id); if (s) Object.assign(s, { lastError: error, lastSyncedAt: new Date().toISOString() }); },
  async saveAccount(a) {
    const existing = demo.accounts.find((x) => x.username === a.username && x.serverUrl === a.serverUrl);
    if (existing) { Object.assign(existing, a, { status: "ok", lastError: null }); return existing.id; }
    const id = randomUUID();
    demo.accounts.push({ ...a, id, status: "ok", lastError: null });
    return id;
  },
  async setAccountStatus(id, error) { const a = demo.accounts.find((x) => x.id === id); if (a) Object.assign(a, { status: error ? "error" : "ok", lastError: error }); },
  async removeAccount(id) {
    const ids = new Set(demo.sources.filter((s) => s.accountId === id).map((s) => s.id));
    demo.rows = demo.rows.filter((r) => !r.sourceId || !ids.has(r.sourceId));
    demo.sources = demo.sources.filter((s) => s.accountId !== id);
    demo.accounts = demo.accounts.filter((a) => a.id !== id);
  },
  async addSources(list) {
    for (const s of list) {
      if (demo.sources.some((x) => x.url === s.url)) continue;
      if (s.isTarget) demo.sources.forEach((x) => (x.isTarget = false));
      demo.sources.push({ ...s, id: randomUUID(), ctag: null, lastSyncedAt: null, lastError: null });
    }
  },
  async updateSource(id, patch) { const s = demo.sources.find((x) => x.id === id); if (s) Object.assign(s, patch); },
  async setTarget(id) { demo.sources.forEach((s) => (s.isTarget = s.id === id)); },
  async removeSource(id) { demo.rows = demo.rows.filter((r) => r.sourceId !== id); demo.sources = demo.sources.filter((s) => s.id !== id); },
  async link(kind) { if (!demo.links.has(kind)) demo.links.set(kind, newToken()); return demo.links.get(kind)!; },
  async resetLink(kind) { demo.links.set(kind, newToken()); return demo.links.get(kind)!; },
  async feed(token) {
    if (![...demo.links.values()].includes(token)) return null;
    return demo.rows.filter((r) => !r.sourceId || demo.sources.find((s) => s.id === r.sourceId)?.inFeed).map(toFeedRow);
  },
  async sitter(token) {
    if (demo.links.get("sitter") !== token) return null;
    const { SEED_PEOPLE } = await import("../seed");
    return {
      people: SEED_PEOPLE.map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, role: p.role })),
      routines: SEED_RESPONSIBILITIES.filter((r) => r.part !== "weekly").map((r) => ({ person_id: r.personId, title: r.title, part: r.part, weekday: r.weekday })),
    };
  },
};

function toFeedRow(r: Row): FeedRow {
  return { id: r.id, title: r.title, detail: r.notes, location: r.location, starts_at: r.start, ends_at: r.end, all_day: r.allDay, people: r.people, uid: r.uid, recurrence_id: r.recurrenceId, rrule: r.rrule, exdates: r.exdates, updated_at: r.updatedAt };
}

// ---------- Supabase ----------
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}
async function fam(sb: Sb) {
  return check(await sb.rpc("wos_my_family_id")) as string;
}
const EVENT_COLS = "id, title, detail, location, starts_at, ends_at, all_day, people, source_id, uid, recurrence_id, href, etag, recurring, rrule, exdates, updated_at";
type EventRow = { id: string; title: string; detail: string | null; location: string | null; starts_at: string; ends_at: string | null; all_day: boolean; people: string[]; source_id: string | null; uid: string | null; recurrence_id: string; href: string | null; etag: string | null; recurring: boolean; rrule: string | null; exdates: string[]; updated_at: string };
function fromRow(r: EventRow): Row {
  return { id: r.id, title: r.title, notes: r.detail, location: r.location, start: new Date(r.starts_at).toISOString(), end: r.ends_at ? new Date(r.ends_at).toISOString() : null, allDay: r.all_day, people: r.people ?? [], sourceId: r.source_id, uid: r.uid, recurrenceId: r.recurrence_id ?? "", href: r.href, etag: r.etag, recurring: r.recurring || Boolean(r.rrule), rrule: r.rrule, exdates: r.exdates ?? [], updatedAt: r.updated_at };
}
type SourceRow = { id: string; account_id: string | null; kind: "caldav" | "ics"; url: string; name: string; color: string | null; enabled: boolean; is_target: boolean; in_feed: boolean; people: string[]; ctag: string | null; last_synced_at: string | null; last_error: string | null };
function fromSource(s: SourceRow): CalSource {
  return { id: s.id, accountId: s.account_id, kind: s.kind, url: s.url, name: s.name, color: s.color, enabled: s.enabled, isTarget: s.is_target, inFeed: s.in_feed, people: s.people ?? [], ctag: s.ctag, lastSyncedAt: s.last_synced_at, lastError: s.last_error };
}

const supaData: CalendarData = {
  async events(from, to) {
    const sb = await supabaseServer();
    const [single, series, sources] = await Promise.all([
      // an event shows if it overlaps the window; look back a little for long ones
      sb.from("wos_events").select(EVENT_COLS).is("rrule", null).lt("starts_at", to).gte("starts_at", new Date(new Date(from).getTime() - 31 * 86400000).toISOString()).order("starts_at").limit(3000),
      sb.from("wos_events").select(EVENT_COLS).not("rrule", "is", null).is("source_id", null).lt("starts_at", to),
      sb.from("wos_cal_sources").select("id, enabled"),
    ]);
    if (single.error && (single.error as { code?: string }).code === "42703" || sources.error) {
      // Calendar tables not migrated yet: fall back to the original events table so the board still works.
      const legacy = check(await sb.from("wos_events").select("id, title, detail, starts_at").gte("starts_at", from).lt("starts_at", to).order("starts_at")) ?? [];
      return legacy.map((r) => fromRow({ ...(r as { id: string; title: string; detail: string | null; starts_at: string }), location: null, ends_at: null, all_day: false, people: [], source_id: null, uid: null, recurrence_id: "", href: null, etag: null, recurring: false, rrule: null, exdates: [], updated_at: r.starts_at as string }));
    }
    const off = new Set((check(sources) ?? []).filter((s) => !s.enabled).map((s) => s.id as string));
    const rows = [...(check(single) ?? []), ...(check(series) ?? [])].map((r) => fromRow(r as EventRow)).filter((r) => !r.sourceId || !off.has(r.sourceId));
    return expandRows(rows, new Date(from), new Date(to));
  },
  async event(id) {
    const sb = await supabaseServer();
    const { rowId } = splitId(id);
    const { data } = await sb.from("wos_events").select(EVENT_COLS).eq("id", rowId).maybeSingle();
    return data ? findOcc([fromRow(data as EventRow)], id) : null;
  },
  async sources() {
    const sb = await supabaseServer();
    return (check(await sb.from("wos_cal_sources").select("*").order("created_at")) ?? []).map((s) => fromSource(s as SourceRow));
  },
  async accounts() {
    const sb = await supabaseServer();
    const rows = check(await sb.from("wos_cal_accounts").select("id, person_id, label, server_url, username, status, last_error").order("created_at")) ?? [];
    return rows.map((a) => ({ id: a.id, personId: a.person_id, label: a.label, serverUrl: a.server_url, username: a.username, status: a.status, lastError: a.last_error }));
  },
  async addLocal(e) {
    const sb = await supabaseServer();
    const row = check(await sb.from("wos_events").insert({ family_id: await fam(sb), title: e.title, detail: e.notes, location: e.location, starts_at: e.start, ends_at: e.end, all_day: e.allDay, people: e.people, rrule: e.rrule, recurring: Boolean(e.rrule) }).select("id").single());
    return (row as { id: string }).id;
  },
  async updateLocal(id, e) {
    const sb = await supabaseServer();
    check(await sb.from("wos_events").update({ title: e.title, detail: e.notes, location: e.location, starts_at: e.start, ends_at: e.end, all_day: e.allDay, people: e.people, rrule: e.rrule, recurring: Boolean(e.rrule), updated_at: new Date().toISOString() }).eq("id", id).is("source_id", null));
  },
  async skipLocal(id, rid) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_events").select("exdates").eq("id", id).single();
    check(await sb.from("wos_events").update({ exdates: [...((data?.exdates as string[]) ?? []), rid], updated_at: new Date().toISOString() }).eq("id", id));
  },
  async removeLocal(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_events").delete().eq("id", id).is("source_id", null));
  },
  async syncTargets() {
    const sb = await supabaseServer();
    const rows = (check(await sb.rpc("wos_cal_sync_targets")) ?? []) as { source_id: string; kind: "caldav" | "ics"; url: string; name: string; people: string[]; ctag: string | null; last_synced_at: string | null; account_id: string | null; server_url: string; username: string; secret_enc: string; principal_url: string | null; home_url: string | null }[];
    return rows.map((r) => ({
      sourceId: r.source_id, kind: r.kind, url: r.url, name: r.name, people: r.people ?? [], ctag: r.ctag, lastSyncedAt: r.last_synced_at,
      account: r.account_id ? { accountId: r.account_id, serverUrl: r.server_url, username: r.username, secretEnc: r.secret_enc, principalUrl: r.principal_url, homeUrl: r.home_url } : null,
    }));
  },
  async accountSecret(id) {
    const sb = await supabaseServer();
    const rows = (check(await sb.rpc("wos_cal_account_secret", { p_account: id })) ?? []) as { server_url: string; username: string; secret_enc: string; principal_url: string | null; home_url: string | null }[];
    const r = rows[0];
    return r ? { accountId: id, serverUrl: r.server_url, username: r.username, secretEnc: r.secret_enc, principalUrl: r.principal_url, homeUrl: r.home_url } : null;
  },
  async applySync(sourceId, rows, ctag, from, to) {
    const sb = await supabaseServer();
    // dedupe: a resource can repeat a uid/recurrence pair
    const uniq = [...new Map(rows.map((r) => [`${r.uid}|${r.recurrence_id}`, r])).values()];
    check(await sb.rpc("wos_cal_apply", { p_source: sourceId, p_rows: uniq, p_ctag: ctag, p_from: from.toISOString(), p_to: to.toISOString() }));
  },
  async markSource(id, error) {
    const sb = await supabaseServer();
    await sb.rpc("wos_cal_mark", { p_source: id, p_error: error });
  },
  async saveAccount(a) {
    const sb = await supabaseServer();
    const row = { person_id: a.personId, label: a.label, server_url: a.serverUrl, username: a.username, secret_enc: a.secretEnc, principal_url: a.principalUrl, home_url: a.homeUrl, status: "ok", last_error: null };
    const { data: existing } = await sb.from("wos_cal_accounts").select("id").eq("username", a.username).eq("server_url", a.serverUrl).maybeSingle();
    if (existing) {
      check(await sb.from("wos_cal_accounts").update(row).eq("id", existing.id));
      return existing.id as string;
    }
    const id = randomUUID();
    check(await sb.from("wos_cal_accounts").insert({ ...row, id, family_id: await fam(sb) }));
    return id;
  },
  async setAccountStatus(id, error) {
    const sb = await supabaseServer();
    await sb.from("wos_cal_accounts").update({ status: error ? "error" : "ok", last_error: error }).eq("id", id);
  },
  async removeAccount(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_cal_accounts").delete().eq("id", id));
  },
  async addSources(list) {
    if (!list.length) return;
    const sb = await supabaseServer();
    const family = await fam(sb);
    if (list.some((s) => s.isTarget)) check(await sb.from("wos_cal_sources").update({ is_target: false }).eq("is_target", true));
    check(await sb.from("wos_cal_sources").upsert(list.map((s) => ({
      family_id: family, account_id: s.accountId, kind: s.kind, url: s.url, name: s.name, color: s.color, enabled: s.enabled, is_target: s.isTarget, in_feed: s.inFeed, people: s.people,
    })), { onConflict: "family_id,url", ignoreDuplicates: true }));
  },
  async updateSource(id, p) {
    const sb = await supabaseServer();
    const row: Record<string, unknown> = {};
    if (p.enabled !== undefined) row.enabled = p.enabled;
    if (p.inFeed !== undefined) row.in_feed = p.inFeed;
    if (p.people !== undefined) row.people = p.people;
    if (p.name !== undefined) row.name = p.name;
    check(await sb.from("wos_cal_sources").update(row).eq("id", id));
  },
  async setTarget(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_cal_sources").update({ is_target: false }).eq("is_target", true));
    if (id) check(await sb.from("wos_cal_sources").update({ is_target: true }).eq("id", id));
  },
  async removeSource(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_cal_sources").delete().eq("id", id));
  },
  async link(kind) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_cal_links").select("token").eq("kind", kind).maybeSingle();
    if (data) return data.token as string;
    return this.resetLink(kind);
  },
  async resetLink(kind) {
    const sb = await supabaseServer();
    const token = newToken();
    check(await sb.from("wos_cal_links").upsert({ family_id: await fam(sb), kind, token, created_at: new Date().toISOString() }));
    return token;
  },
  async feed(token) {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("wos_cal_feed", { p_token: token });
    if (error) throw error;
    const rows = (data ?? []) as (Omit<FeedRow, "exdates"> & { exdates?: string[] })[];
    if (!rows.length) {
      // an unknown token and an empty calendar look the same; tell them apart
      const { data: ok } = await sb.rpc("wos_cal_link_ok", { p_token: token });
      if (!ok) return null;
    }
    return rows.map((r) => ({ ...r, exdates: r.exdates ?? [] }));
  },
  async sitter(token) {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("wos_cal_sitter", { p_token: token });
    return (data as SitterData | null) ?? null;
  },
};

export const calendar: CalendarData = hasSupabase ? supaData : demoData;
