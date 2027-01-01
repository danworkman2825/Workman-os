import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Person } from "@/lib/types";
import { notify } from "@/lib/push";
import { agentDb } from "./db";
import { systemPrompt } from "./prompt";
import { agentRole, ToolInputError, type AgentTool, type Speaker, type ToolContext } from "./registry";
import { nowContext } from "./time";
import { toolByName, toolsFor } from "./tools";

/** The agent turns on when a key is set in Vercel. Nothing is ever stored in the repo. */
export const brainReady = () => Boolean(process.env.ANTHROPIC_API_KEY);
const MODEL = () => process.env.WOS_AGENT_MODEL || "claude-opus-5-5";
const EFFORT = () => (process.env.WOS_AGENT_EFFORT as "low" | "medium" | "high" | undefined) || "low";
const MAX_STEPS = 8;

export type AgentEvent =
  | { type: "status"; text: string }
  | { type: "text"; delta: string }
  | { type: "action"; action: { id: string; summary: string; status: "done" | "proposed" | "request" | "failed" } }
  | { type: "error"; message: string }
  | { type: "done"; conversationId: string };

type Content = Anthropic.Beta.BetaContentBlockParam;

/**
 * One turn: the person's message in, Jarvis's reply out, with any number of tool calls in between.
 * History is replayed exactly as stored (thinking blocks included) and never edited.
 */
export async function runTurn(opts: {
  speaker: Speaker;
  people: Person[];
  text: string;
  emit: (e: AgentEvent) => void;
  startNew?: boolean;
  client?: Anthropic;
}) {
  const { speaker, people, emit } = opts;
  const role = agentRole(speaker);
  if (!role) throw new Error("This profile can't use Jarvis.");
  const convo = await agentDb.conversation(speaker.id, opts.startNew);
  const ctx: ToolContext = { speaker, people, conversationId: convo.id };
  const tools = toolsFor(role);

  const messages: Anthropic.Beta.BetaMessageParam[] = convo.messages.map((m) => ({ role: m.role, content: m.content as Content[] }));
  const userContent: Content[] = [
    { type: "text", text: `<now>${nowContext()}</now>` },
    { type: "text", text: opts.text },
  ];
  messages.push({ role: "user", content: userContent });
  await agentDb.append(speaker.id, convo.id, "user", userContent);

  const client = opts.client ?? new Anthropic();
  const model = MODEL();
  const useFallbacks = !model.startsWith("claude-haiku");

  for (let step = 0; step < MAX_STEPS; step++) {
    const stream = client.beta.messages.stream({
      model,
      max_tokens: 16000,
      system: systemPrompt(speaker, people),
      tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema })),
      messages,
      output_config: { effort: EFFORT() },
      cache_control: { type: "ephemeral" },
      ...(useFallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    });
    stream.on("text", (delta) => emit({ type: "text", delta }));
    const msg = await stream.finalMessage();

    if (msg.stop_reason === "refusal") {
      const text = "I can't help with that one. Mom or Dad can, though.";
      emit({ type: "text", delta: text });
      const kept = msg.content.length ? msg.content : [{ type: "text" as const, text }];
      await agentDb.append(speaker.id, convo.id, "assistant", kept);
      break;
    }

    messages.push({ role: "assistant", content: msg.content as Content[] });
    await agentDb.append(speaker.id, convo.id, "assistant", msg.content);
    if (msg.stop_reason !== "tool_use") break;

    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const block of msg.content) {
      if (block.type !== "tool_use") continue;
      const input = (block.input && typeof block.input === "object" ? block.input : {}) as Record<string, unknown>;
      const out = await runTool(ctx, block.name, input, emit);
      results.push({ type: "tool_result", tool_use_id: block.id, content: out.content, ...(out.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: results });
    await agentDb.append(speaker.id, convo.id, "user", results);
    if (step === MAX_STEPS - 1) emit({ type: "text", delta: "\n\nThat took a lot of steps, so I stopped here. Ask me to keep going if you need more." });
  }
  emit({ type: "done", conversationId: convo.id });
}

/** Run one tool call with the speaker's permissions. Errors go back to the model as text. */
export async function runTool(
  ctx: ToolContext,
  name: string,
  input: Record<string, unknown>,
  emit: (e: AgentEvent) => void,
): Promise<{ content: string; isError?: boolean }> {
  const role = agentRole(ctx.speaker)!;
  const tool = toolByName(name);
  const access = tool?.access[role];
  if (!tool || !access) return { content: `${ctx.speaker.displayName} can't use ${name}.`, isError: true };
  emit({ type: "status", text: tool.status });
  try {
    if (access === "confirm") {
      const preview = tool.preview ? await tool.preview(ctx, input) : tool.status;
      const id = await agentDb.logAction({ personId: ctx.speaker.id, conversationId: ctx.conversationId, tool: tool.name, input, summary: preview, status: "proposed" });
      emit({ type: "action", action: { id, summary: preview, status: "proposed" } });
      return { content: `Waiting for ${ctx.speaker.displayName} to tap Confirm on screen: ${preview}. Nothing has changed yet.` };
    }
    if (access === "request") return await sendRequest(ctx, tool, input, emit);
    const res = await tool.run(ctx, input);
    if (res.summary) {
      const id = await agentDb.logAction({ personId: ctx.speaker.id, conversationId: ctx.conversationId, tool: tool.name, input: res.logInput ?? input, summary: res.summary, status: "done" });
      emit({ type: "action", action: { id, summary: res.summary, status: "done" } });
    }
    return { content: res.content, isError: res.isError };
  } catch (e) {
    if (e instanceof ToolInputError) return { content: e.message, isError: true };
    console.error(`[jarvis] ${name} failed`, e);
    const summary = `Couldn't finish: ${tool.status.toLowerCase()}`;
    const id = await agentDb
      .logAction({ personId: ctx.speaker.id, conversationId: ctx.conversationId, tool: tool.name, input, summary, status: "failed" })
      .catch(() => "");
    emit({ type: "action", action: { id, summary, status: "failed" } });
    return {
      content:
        ctx.speaker.role === "parent" && !(await isPhone())
          ? "That didn't save. Parents can make changes from their own phone, not the kitchen iPad."
          : "That didn't save because of an app error. Suggest trying again in a minute.",
      isError: true,
    };
  }
}

async function isPhone() {
  const { store } = await import("@/lib/store");
  return Boolean(await store.me());
}

async function sendRequest(ctx: ToolContext, tool: AgentTool, input: Record<string, unknown>, emit: (e: AgentEvent) => void) {
  if (!tool.toRequest) return { content: "Ask Mom or Dad for this one.", isError: true };
  const { kind, summary } = await tool.toRequest(ctx, input);
  // When a parent says yes, the same tool runs with these inputs. "person" defaults to the kid who asked.
  const props = tool.input_schema.properties;
  const filled = "person" in props && !input.person ? { ...input, person: ctx.speaker.displayName } : input;
  await agentDb.createRequest({ fromPerson: ctx.speaker.id, kind, summary, payload: { tool: tool.name, input: filled } });
  const parents = ctx.people.filter((p) => p.role === "parent").map((p) => p.id);
  await notify(parents, { title: `${ctx.speaker.displayName} is asking`, body: summary, url: "/jarvis" });
  const line = "Sent to Mom and Dad for a yes";
  const id = await agentDb.logAction({ personId: ctx.speaker.id, conversationId: ctx.conversationId, tool: tool.name, input, summary: `${line}: ${summary.replace(`${ctx.speaker.displayName} `, "")}`, status: "done" });
  emit({ type: "action", action: { id, summary: line, status: "request" } });
  return { content: `Sent to Mom and Dad as a request (${summary}). It happens once they approve it.` };
}
