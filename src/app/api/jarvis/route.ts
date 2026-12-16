import { cookies } from "next/headers";
import { brainReady, runTurn, type AgentEvent } from "@/lib/agent/brain";
import { FRESH_COOKIE } from "@/lib/agent/prompt";
import { currentSpeaker } from "@/lib/agent/speaker";

export const maxDuration = 120;

/** POST { text } -> newline-delimited JSON events while Jarvis works. */
export async function POST(request: Request) {
  const { speaker, people } = await currentSpeaker();
  if (!speaker) return Response.json({ error: "Pick who you are first." }, { status: 401 });
  if (!brainReady()) return Response.json({ error: "Jarvis isn't switched on yet." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, 2000) : "";
  if (!text) return Response.json({ error: "Say something first." }, { status: 400 });

  // "New chat" was tapped: this message starts a fresh conversation.
  const jar = await cookies();
  const startNew = jar.get(FRESH_COOKIE)?.value === speaker.id;
  if (startNew) jar.delete(FRESH_COOKIE);

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: AgentEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        await runTurn({ speaker, people, text, emit, startNew });
      } catch (e) {
        console.error("[jarvis] turn failed", e);
        emit({ type: "error", message: "Jarvis hit a snag. Try again in a minute." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
