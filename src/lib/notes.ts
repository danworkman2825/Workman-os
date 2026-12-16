import "server-only";
import { hasSupabase, supabaseServer } from "./supabase";

/** A short note on the kitchen board and the kid's own screen. forPerson null = everyone. */
export type BoardNote = { id: string; forPerson: string | null; fromPerson: string | null; body: string; createdAt: string; expiresAt: string; seenAt: string | null };

export interface NotesData {
  /** Notes still showing: not expired, and personal ones not yet tapped "Got it". */
  active(): Promise<BoardNote[]>;
  /** Everything from the last few days, for the parents' AI to review. */
  recent(): Promise<BoardNote[]>;
  add(n: { forPerson: string | null; fromPerson: string | null; body: string; hours: number }): Promise<BoardNote>;
  seen(id: string): Promise<void>;
  remove(id: string): Promise<void>;
}

const live = (n: BoardNote, now = Date.now()) => new Date(n.expiresAt).getTime() > now && !(n.forPerson && n.seenAt);

// ---------- Demo ----------
const g = globalThis as unknown as { __wosNotes?: BoardNote[] };
const demo = (g.__wosNotes ??= []);
const demoData: NotesData = {
  async active() { return demo.filter((n) => live(n)); },
  async recent() { return [...demo]; },
  async add(n) {
    const now = new Date();
    const note = { id: `n${now.getTime()}${demo.length}`, forPerson: n.forPerson, fromPerson: n.fromPerson, body: n.body, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + n.hours * 3600e3).toISOString(), seenAt: null };
    demo.push(note);
    return note;
  },
  async seen(id) { const n = demo.find((x) => x.id === id); if (n && n.forPerson) n.seenAt = new Date().toISOString(); },
  async remove(id) { const i = demo.findIndex((x) => x.id === id); if (i >= 0) demo.splice(i, 1); },
};

// ---------- Supabase ----------
type Row = { id: string; for_person: string | null; from_person: string | null; body: string; created_at: string; expires_at: string; seen_at: string | null };
const toNote = (r: Row): BoardNote => ({ id: r.id, forPerson: r.for_person, fromPerson: r.from_person, body: r.body, createdAt: r.created_at, expiresAt: r.expires_at, seenAt: r.seen_at });
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
const missing = (e: unknown) => ["42P01", "PGRST200", "PGRST202", "PGRST205", "42883"].includes((e as { code?: string })?.code ?? "");

const supaData: NotesData = {
  async active() {
    const sb = await supabaseServer();
    try {
      const rows = (check(await sb.from("wos_notes").select("*").gt("expires_at", new Date().toISOString()).order("created_at")) ?? []) as Row[];
      return rows.map(toNote).filter((n) => live(n));
    } catch (e) {
      if (missing(e)) return []; // table not there yet: no notes strip
      throw e;
    }
  },
  async recent() {
    const sb = await supabaseServer();
    const since = new Date(Date.now() - 3 * 86400e3).toISOString();
    const rows = (check(await sb.from("wos_notes").select("*").or(`created_at.gte.${since},expires_at.gt.${new Date().toISOString()}`).order("created_at")) ?? []) as Row[];
    return rows.map(toNote);
  },
  async add(n) {
    const sb = await supabaseServer();
    const { data: fam } = await sb.rpc("wos_my_family_id");
    const row = check(
      await sb
        .from("wos_notes")
        .insert({ family_id: fam, for_person: n.forPerson, from_person: n.fromPerson, body: n.body, expires_at: new Date(Date.now() + n.hours * 3600e3).toISOString() })
        .select("*")
        .single(),
    ) as Row;
    return toNote(row);
  },
  async seen(id) {
    const sb = await supabaseServer();
    check(await sb.rpc("wos_note_seen", { p_note: id }));
  },
  async remove(id) {
    const sb = await supabaseServer();
    check(await sb.from("wos_notes").delete().eq("id", id));
  },
};

export const notes: NotesData = hasSupabase ? supaData : demoData;
