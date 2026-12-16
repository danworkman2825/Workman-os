import type { AgentAction, StoredMessage } from "./db";

export type ChatItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "scout"; id: string; text: string }
  | { kind: "action"; id: string; summary: string; status: "done" | "proposed" | "request" | "failed" | "confirmed" | "cancelled" };

type Block = { type?: string; text?: string };

/** Turn stored API messages + the action log into what the chat screen shows. */
export function toChat(messages: StoredMessage[], actions: AgentAction[]): ChatItem[] {
  const items: { at: string; order: number; item: ChatItem }[] = [];
  messages.forEach((m, i) => {
    const blocks = m.content as Block[];
    if (m.role === "user") {
      const texts = blocks.filter((b) => b.type === "text" && b.text && !b.text.startsWith("<now>") && !b.text.startsWith("<app>"));
      const text = texts.map((b) => b.text).join("\n").trim();
      if (text) items.push({ at: m.createdAt, order: i * 2, item: { kind: "user", id: m.id, text } });
    } else {
      const text = blocks.filter((b) => b.type === "text" && b.text).map((b) => b.text).join("").trim();
      if (text) items.push({ at: m.createdAt, order: i * 2, item: { kind: "scout", id: m.id, text } });
    }
  });
  for (const a of actions) {
    const status = a.summary.startsWith("Sent to Mom and Dad for a yes") ? "request" : a.status;
    // Actions happen while the assistant message that called the tool is being handled; they sort right after it.
    items.push({ at: a.createdAt, order: Number.MAX_SAFE_INTEGER, item: { kind: "action", id: a.id, summary: a.summary, status } });
  }
  return items.sort((x, y) => x.at.localeCompare(y.at) || x.order - y.order).map((x) => x.item);
}
