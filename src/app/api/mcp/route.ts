import { ToolInputError, type AgentTool, type Speaker } from "@/lib/agent/registry";
import { agentDb } from "@/lib/agent/db";
import { nowContext } from "@/lib/agent/time";
import { toolsFor } from "@/lib/agent/tools";
import { json, mcpUrl, origin, SCOPE } from "@/lib/connector/oauth";
import { store } from "@/lib/store";
import { hasSupabase, supabaseDetached, withBearer } from "@/lib/supabase";

/**
 * Workman OS as an MCP server, for ChatGPT developer mode and Claude custom connectors.
 * Mom and Dad sign in through /oauth/authorize; every call runs as that parent with the same
 * tools and row security Jarvis uses. Stateless Streamable HTTP: JSON in, JSON out.
 */
export const maxDuration = 60;

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
// Kid-only tools (asking parents, safety alerts) make no sense from a parent's ChatGPT.
const SKIP = new Set(["ask_parents", "tell_parents_now"]);
const READ_ONLY = /^(get_|list_|family_today$|family_pulse$)/;
const DESTRUCTIVE = /^(remove_|pay_)/;

const INSTRUCTIONS = `Workman OS is the Workman family's app (Denver, Colorado). Mom and Dad use these tools to run the family: jobs (daily responsibilities), gigs (paid extra work kids claim), goals, money (Spend / Save / Tithing), the family calendar, the prize store and points, homework, kids' athletic training (plans and logging sessions), the parents' gym and Hyrox plan (logging sets, PRs, lift history), MVSCL habits and Sunday check-ins (Mind, Vitality, Soul, Character, Legacy), and the family pulse (mood trends). To reach the kids (for example from a scheduled routine), post_note puts a note on the kitchen board and the kid's screen and buzzes their phone; send_notification only buzzes phones. Kids: Leo 16, Rocky 9, Goldie 7, Rome 4. Refer to people by first name. Times are America/Denver. Call get_today first if you need today's date. Keep the tone encouraging; never write about anger.`;

type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

const today: AgentTool = {
  name: "get_today",
  status: "Checking the date",
  description: "Today's date, the time in Denver, and the dates of the next 7 days. Use before adding or reading anything by date.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct" },
  async run() {
    return { content: nowContext() };
  },
};

function tools(): AgentTool[] {
  return [today, ...toolsFor("parent").filter((t) => !SKIP.has(t.name))];
}

function describe(t: AgentTool) {
  const readOnly = t.name === "get_today" || READ_ONLY.test(t.name);
  return {
    name: t.name,
    title: t.status,
    description: t.description,
    inputSchema: t.input_schema,
    annotations: { title: t.status, readOnlyHint: readOnly, destructiveHint: DESTRUCTIVE.test(t.name), openWorldHint: false },
    securitySchemes: [{ type: "oauth2", scopes: [SCOPE] }],
  };
}

function unauthorized(req: Request, why = "Sign in to Workman OS") {
  const base = origin(req);
  return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: why } }, 401, {
    "www-authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource", scope="${SCOPE}", error="invalid_token", error_description="${why}"`,
  });
}

async function whoIsThis(jwt: string): Promise<Speaker | null> {
  if (!hasSupabase) {
    // Demo mode only (no database): act as Dad so the connector can be tried locally.
    const dad = (await store.people()).find((p) => p.role === "parent");
    return dad ? { ...dad, age: null } : null;
  }
  const { data, error } = await supabaseDetached(jwt).auth.getUser(jwt);
  if (error || !data.user) return null;
  const me = await withBearer(jwt, () => store.me());
  return me && me.role === "parent" ? { ...me, age: null } : null;
}

async function call(speaker: Speaker, name: string, input: Record<string, unknown>, app: string) {
  const tool = tools().find((t) => t.name === name);
  if (!tool) return { content: [{ type: "text", text: `No tool named ${name}.` }], isError: true };
  const people = await store.people();
  try {
    const res = await tool.run({ speaker, people, conversationId: "" }, input ?? {});
    if (res.summary) {
      await agentDb
        .logAction({ personId: speaker.id, conversationId: null, tool: tool.name, input, summary: `${res.summary} (from ${app})`, status: "done" })
        .catch(() => "");
    }
    return { content: [{ type: "text", text: res.content }], isError: Boolean(res.isError) };
  } catch (e) {
    if (e instanceof ToolInputError) return { content: [{ type: "text", text: e.message }], isError: true };
    console.error(`[connector] ${name} failed`, e);
    return { content: [{ type: "text", text: "That didn't save because of an app error. Try again in a minute." }], isError: true };
  }
}

async function handle(msg: Rpc, speaker: Speaker, app: string) {
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id ?? null, result });
  const err = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return ok({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "workman-os", title: "Workman OS", version: "1.0.0" },
        instructions: `${INSTRUCTIONS} You're signed in as ${speaker.displayName}.`,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: tools().map(describe) });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const args = (msg.params?.arguments ?? {}) as Record<string, unknown>;
      return ok(await call(speaker, name, args, app));
    }
    case "resources/list":
      return ok({ resources: [] });
    case "prompts/list":
      return ok({ prompts: [] });
    default:
      return err(-32601, `Method not found: ${msg.method}`);
  }
}

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const jwt = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!jwt) return unauthorized(req);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  const speaker = await whoIsThis(jwt);
  if (!speaker) return unauthorized(req, "Your Workman OS sign-in expired or isn't a parent account");

  const app = /claude/i.test(req.headers.get("user-agent") ?? "") ? "Claude" : "ChatGPT";
  const run = () => (hasSupabase ? withBearer(jwt, fn) : fn());
  const fn = async () => {
    const list = (Array.isArray(body) ? body : [body]) as Rpc[];
    const out = [];
    for (const m of list) {
      if (!m || typeof m.method !== "string") {
        out.push({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } });
        continue;
      }
      if (m.id === undefined || m.method.startsWith("notifications/")) continue; // notifications get no reply
      out.push(await handle(m, speaker, app));
    }
    return out;
  };
  const out = await run();
  if (!out.length) return new Response(null, { status: 202 });
  return json(Array.isArray(body) ? out : out[0]);
}

export function GET(req: Request) {
  // No server-sent stream: everything is request and response.
  return new Response(JSON.stringify({ name: "Workman OS", mcp: mcpUrl(origin(req)) }), {
    status: 405,
    headers: { allow: "POST", "content-type": "application/json" },
  });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}
