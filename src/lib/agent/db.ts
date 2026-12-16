import "server-only";
import { randomUUID } from "node:crypto";
import { hasSupabase, supabaseServer } from "@/lib/supabase";
import type { RequestKind } from "./registry";

export type StoredMessage = { id: string; role: "user" | "assistant"; content: unknown[]; createdAt: string };
export type ActionStatus = "done" | "proposed" | "confirmed" | "cancelled" | "failed";
export type AgentAction = {
  id: string;
  personId: string;
  conversationId: string | null;
  tool: string;
  input: Record<string, unknown>;
  summary: string;
  status: ActionStatus;
  createdAt: string;
};
export type AgentRequest = {
  id: string;
  fromPerson: string;
  kind: RequestKind;
  summary: string;
  payload: { tool?: string; input?: Record<string, unknown> };
  status: "open" | "approved" | "declined";
  createdAt: string;
};

/** A conversation goes quiet after this long; the next message starts a fresh one. */
const IDLE_MS = 4 * 60 * 60 * 1000;
/** Past this many stored messages the next message starts fresh (history is never trimmed or edited). */
const MAX_MESSAGES = 80;

export interface AgentDb {
  conversation(personId: string, startNew?: boolean): Promise<{ id: string; messages: StoredMessage[] }>;
  append(personId: string, conversationId: string, role: "user" | "assistant", content: unknown[]): Promise<void>;
  logAction(a: Omit<AgentAction, "id" | "createdAt">): Promise<string>;
  action(id: string): Promise<AgentAction | null>;
  setActionStatus(id: string, status: ActionStatus, summary?: string): Promise<void>;
  actions(conversationId: string): Promise<AgentAction[]>;
  recentActions(limit: number): Promise<AgentAction[]>;
  createRequest(r: { fromPerson: string; kind: RequestKind; summary: string; payload: AgentRequest["payload"] }): Promise<string>;
  requests(status?: AgentRequest["status"]): Promise<AgentRequest[]>;
  request(id: string): Promise<AgentRequest | null>;
  decideRequest(id: string, status: "approved" | "declined", by: string): Promise<void>;
}

/** Drop a leading run that can't start a conversation (an assistant turn, or tool results without their call). */
function trimToValidStart(msgs: StoredMessage[]): StoredMessage[] {
  let i = 0;
  while (
    i < msgs.length &&
    (msgs[i].role !== "user" || (msgs[i].content as { type?: string }[]).some((b) => b?.type === "tool_result"))
  )
    i++;
  return msgs.slice(i);
}


// ---------- Demo (server memory) ----------
type Mem = { msgs: (StoredMessage & { personId: string; conversationId: string })[]; actions: AgentAction[]; requests: AgentRequest[] };
const g = globalThis as unknown as { __wosAgent?: Mem };
const mem = (g.__wosAgent ??= { msgs: [], actions: [], requests: [] });

const demoDb: AgentDb = {
  async conversation(personId, startNew) {
    const mine = mem.msgs.filter((m) => m.personId === personId);
    const last = mine.at(-1);
    if (startNew || !last || Date.now() - Date.parse(last.createdAt) > IDLE_MS) return { id: randomUUID(), messages: [] };
    const msgs = mine.filter((m) => m.conversationId === last.conversationId);
    if (msgs.length >= MAX_MESSAGES) return { id: randomUUID(), messages: [] };
    return { id: last.conversationId, messages: trimToValidStart(msgs) };
  },
  async append(personId, conversationId, role, content) {
    mem.msgs.push({ id: randomUUID(), personId, conversationId, role, content, createdAt: new Date().toISOString() });
  },
  async logAction(a) {
    const id = randomUUID();
    mem.actions.push({ ...a, id, createdAt: new Date().toISOString() });
    return id;
  },
  async action(id) {
    return mem.actions.find((a) => a.id === id) ?? null;
  },
  async setActionStatus(id, status, summary) {
    const a = mem.actions.find((x) => x.id === id);
    if (a) Object.assign(a, { status }, summary ? { summary } : {});
  },
  async actions(conversationId) {
    return mem.actions.filter((a) => a.conversationId === conversationId);
  },
  async recentActions(limit) {
    return [...mem.actions].reverse().slice(0, limit);
  },
  async createRequest(r) {
    const id = randomUUID();
    mem.requests.push({ ...r, id, status: "open", createdAt: new Date().toISOString() });
    return id;
  },
  async requests(status) {
    return [...mem.requests].reverse().filter((r) => !status || r.status === status);
  },
  async request(id) {
    return mem.requests.find((r) => r.id === id) ?? null;
  },
  async decideRequest(id, status) {
    const r = mem.requests.find((x) => x.id === id);
    if (r && r.status === "open") r.status = status;
  },
};

// ---------- Supabase ----------
async function famId(sb: Awaited<ReturnType<typeof supabaseServer>>) {
  const { data } = await sb.rpc("wos_my_family_id");
  return data as string;
}
function check<T>(r: { data: T; error: unknown }) {
  if (r.error) throw r.error;
  return r.data;
}
type ActionRow = { id: string; person_id: string; conversation_id: string | null; tool: string; input: Record<string, unknown>; summary: string; status: ActionStatus; created_at: string };
const toAction = (r: ActionRow): AgentAction => ({
  id: r.id, personId: r.person_id, conversationId: r.conversation_id, tool: r.tool, input: r.input, summary: r.summary, status: r.status, createdAt: r.created_at,
});
type RequestRow = { id: string; from_person: string; kind: RequestKind; summary: string; payload: AgentRequest["payload"]; status: AgentRequest["status"]; created_at: string };
const toRequest = (r: RequestRow): AgentRequest => ({
  id: r.id, fromPerson: r.from_person, kind: r.kind, summary: r.summary, payload: r.payload, status: r.status, createdAt: r.created_at,
});

const supaDb: AgentDb = {
  async conversation(personId, startNew) {
    const sb = await supabaseServer();
    const { data: last } = await sb
      .from("wos_agent_messages")
      .select("conversation_id, created_at")
      .eq("person_id", personId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (startNew || !last || Date.now() - Date.parse(last.created_at) > IDLE_MS) return { id: randomUUID(), messages: [] };
    const rows =
      check(
        await sb
          .from("wos_agent_messages")
          .select("id, role, content, created_at")
          .eq("person_id", personId)
          .eq("conversation_id", last.conversation_id)
          .order("created_at", { ascending: false })
          .limit(MAX_MESSAGES),
      ) ?? [];
    if (rows.length >= MAX_MESSAGES) return { id: randomUUID(), messages: [] };
    const msgs = rows.reverse().map((r) => ({ id: r.id, role: r.role, content: r.content, createdAt: r.created_at }));
    return { id: last.conversation_id, messages: trimToValidStart(msgs) };
  },
  async append(personId, conversationId, role, content) {
    const sb = await supabaseServer();
    check(await sb.from("wos_agent_messages").insert({ family_id: await famId(sb), person_id: personId, conversation_id: conversationId, role, content }));
  },
  async logAction(a) {
    const sb = await supabaseServer();
    const row = check(
      await sb
        .from("wos_agent_actions")
        .insert({ family_id: await famId(sb), person_id: a.personId, conversation_id: a.conversationId, tool: a.tool, input: a.input, summary: a.summary, status: a.status })
        .select("id")
        .single(),
    );
    return (row as { id: string }).id;
  },
  async action(id) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_agent_actions").select("*").eq("id", id).maybeSingle();
    return data ? toAction(data) : null;
  },
  async setActionStatus(id, status, summary) {
    const sb = await supabaseServer();
    check(await sb.from("wos_agent_actions").update({ status, decided_at: new Date().toISOString(), ...(summary ? { summary } : {}) }).eq("id", id));
  },
  async actions(conversationId) {
    const sb = await supabaseServer();
    return (check(await sb.from("wos_agent_actions").select("*").eq("conversation_id", conversationId).order("created_at")) ?? []).map(toAction);
  },
  async recentActions(limit) {
    const sb = await supabaseServer();
    return (check(await sb.from("wos_agent_actions").select("*").order("created_at", { ascending: false }).limit(limit)) ?? []).map(toAction);
  },
  async createRequest(r) {
    const sb = await supabaseServer();
    const row = check(
      await sb
        .from("wos_agent_requests")
        .insert({ family_id: await famId(sb), from_person: r.fromPerson, kind: r.kind, summary: r.summary, payload: r.payload })
        .select("id")
        .single(),
    );
    return (row as { id: string }).id;
  },
  async requests(status) {
    const sb = await supabaseServer();
    let q = sb.from("wos_agent_requests").select("*").order("created_at", { ascending: false }).limit(30);
    if (status) q = q.eq("status", status);
    return (check(await q) ?? []).map(toRequest);
  },
  async request(id) {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_agent_requests").select("*").eq("id", id).maybeSingle();
    return data ? toRequest(data) : null;
  },
  async decideRequest(id, status, by) {
    const sb = await supabaseServer();
    check(await sb.from("wos_agent_requests").update({ status, decided_by: by, decided_at: new Date().toISOString() }).eq("id", id).eq("status", "open"));
  },
};

export const agentDb: AgentDb = hasSupabase ? supaDb : demoDb;
