import "server-only";
import type { Person, Pillar } from "@/lib/types";

/**
 * Jarvis's tools. Every feature area (calendar, training, gym, MVSCL...) can add its own file under
 * src/lib/agent/tools/ and list it in tools/index.ts. Each tool says who may use it and how:
 *   "direct"  = runs right away
 *   "confirm" = Jarvis proposes it and the person taps Confirm first (money, deleting things)
 *   "request" = sent to Mom and Dad as a request they approve with one tap
 * A role missing from `access` never sees the tool at all.
 */
export type Speaker = Person & { age: number | null };
export type Access = "direct" | "confirm" | "request";
export type AgentRole = "parent" | "teen" | "kid" | "little";

export type ToolContext = {
  speaker: Speaker;
  people: Person[];
  conversationId: string;
};

export type ToolResult = {
  /** What the model reads back. Keep it short and factual. */
  content: string;
  /** Plain-words line for the chat ("Added Soccer, Thu 5:00 PM"). Set only when something changed. */
  summary?: string;
  isError?: boolean;
  /** What the action log keeps instead of the full input, for tools that carry private records. */
  logInput?: Record<string, unknown>;
};

export type JsonSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: false;
};

export type AgentTool = {
  name: string;
  /** Shown while it runs: "Checking the calendar" */
  status: string;
  description: string;
  pillar?: Pillar;
  input_schema: JsonSchema;
  access: Partial<Record<AgentRole, Access>>;
  run(ctx: ToolContext, input: Record<string, unknown>): Promise<ToolResult>;
  /** For "confirm" tools: one line that says what will happen, shown on the Confirm card. */
  preview?(ctx: ToolContext, input: Record<string, unknown>): Promise<string>;
  /** For "request" access: turn the input into a request for Mom and Dad. */
  toRequest?(ctx: ToolContext, input: Record<string, unknown>): Promise<{ kind: RequestKind; summary: string }>;
};

export type RequestKind = "goal" | "event" | "gig_idea" | "help" | "safety" | "other";

export function agentRole(p: Person): AgentRole | null {
  if (p.role === "parent" || p.role === "teen" || p.role === "kid" || p.role === "little") return p.role;
  return null;
}

/** Look up a person by slug or first name, the way the model refers to them. */
export function findPerson(people: Person[], ref: unknown): Person | null {
  if (typeof ref !== "string" || !ref.trim()) return null;
  const k = ref.trim().toLowerCase();
  return (
    people.find((p) => p.slug.toLowerCase() === k || p.displayName.toLowerCase() === k || p.id === ref) ?? null
  );
}

// Small input readers. Tool inputs come from the model, so every field is checked before use.
export const read = {
  str(input: Record<string, unknown>, key: string, max = 200): string | null {
    const v = input[key];
    if (typeof v !== "string") return null;
    const t = v.trim().slice(0, max);
    return t || null;
  },
  num(input: Record<string, unknown>, key: string): number | null {
    const v = input[key];
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  },
  bool(input: Record<string, unknown>, key: string): boolean | null {
    const v = input[key];
    return typeof v === "boolean" ? v : null;
  },
};

export class ToolInputError extends Error {}
