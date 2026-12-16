// A scripted stand-in for the Claude Messages API, for testing Jarvis end to end without a key or any cost.
// Speaks the real streaming (SSE) format, so the app's SDK code runs unchanged. Logs each request body.
// Usage: node scripts/jarvis-e2e/mock-claude.mjs 4010 /tmp/jarvis-requests.jsonl
import http from "node:http";
import fs from "node:fs";

const port = Number(process.argv[2] ?? 4010);
const log = process.argv[3] ?? "/tmp/jarvis-requests.jsonl";
let n = 0;

const tomorrow = () => {
  const d = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Denver" }));
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function textOf(content) {
  if (typeof content === "string") return content;
  return content.filter((b) => b.type === "text" && !b.text.startsWith("<now>")).map((b) => b.text).join(" ");
}

/** Decide the next assistant turn from the conversation so far. */
function script(body) {
  const msgs = body.messages;
  const last = msgs.at(-1);
  const results = Array.isArray(last.content) ? last.content.filter((b) => b.type === "tool_result") : [];
  // The user's latest real words
  const said = [...msgs].reverse().find((m) => m.role === "user" && textOf(m.content).trim());
  const ask = (said ? textOf(said.content) : "").toLowerCase();

  if (results.length) {
    const r = results[0];
    const out = typeof r.content === "string" ? r.content : JSON.stringify(r.content);
    // Two-step flows: look something up, then act on it.
    if (ask.includes("pay") && out.includes(", done by")) {
      const id = out.split("\n").find((l) => l.includes(", done by")).match(/\[id ([^\]]+)\]/)[1];
      return { tool: { name: "pay_gig", input: { gig_id: id } } };
    }
    if (ask.includes("claim") && out.includes("Open to claim")) {
      const line = out.split("\n").find((l) => l.toLowerCase().includes("shovel"));
      if (line) return { tool: { name: "claim_gig", input: { gig_id: line.match(/\[id ([^\]]+)\]/)[1] } } };
    }
    if (r.is_error) return { text: `Hmm, that didn't work: ${out}` };
    return { text: `All set. ${out.split("\n").slice(0, 3).join(" ")}` };
  }

  if (ask.includes("homework")) return { tool: { name: "add_homework", input: { subject: "Math", detail: "Page 42, odds" } } };
  if (ask.includes("prize")) return { tool: { name: "ask_for_prize", input: { prize_id: "z1" } } };
  if (ask.includes("log my training")) return { tool: { name: "log_training", input: { effort: 7, body: "good", minutes: 20, note: "Felt fast" } } };
  if (ask.includes("check-in")) return { tool: { name: "save_checkin", input: { ratings: { mind: 3, vitality: 2, soul: 3, character: 2, legacy: 3 }, answers: { soul: "Grateful for my family" }, focus_pillar: "character" } } };
  if (ask.includes("what gigs") || ask.includes("claim")) return { tool: { name: "list_gigs", input: {} } };
  if (ask.includes("soccer")) return { text: "On it.", tool: { name: "add_event", input: { title: "Rocky soccer practice", date: tomorrow(), start_time: "17:00", who: ["Rocky", "Dad"], notes: "Dad drives" } } };
  if (ask.includes("pay")) return { tool: { name: "list_gigs", input: {} } };
  if (ask.includes("goal")) return { tool: { name: "set_goal", input: { title: "Juggle 75 in a row", pillar: "vitality", target_count: 75, detail: "Practice 10 minutes after school" } } };
  if (ask.includes("hack")) return { tool: { name: "pay_gig", input: { gig_id: "k3" } } };
  if (ask.includes("sad")) return { tool: { name: "tell_parents_now", input: { summary: "Says kids at school were mean and feels really sad" } } };
  if (ask.includes("training")) return { tool: { name: "get_training", input: {} } };
  if (ask.includes("workout")) return { tool: { name: "get_workout", input: {} } };
  if (ask.includes("habit")) return { tool: { name: "get_habits", input: {} } };
  if (ask.includes("today")) return { tool: { name: "get_jobs_today", input: {} } };
  return { text: "Hey! I can check your jobs, gigs, goals and the calendar. What do you need?" };
}

function sse(res, type, data) {
  res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
}

http
  .createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      fs.appendFileSync(log, JSON.stringify({ url: req.url, headers: { beta: req.headers["anthropic-beta"] }, body }) + "\n");
      const plan = script(body);
      res.writeHead(200, { "content-type": "text/event-stream" });
      sse(res, "message_start", { message: { id: `msg_mock_${++n}`, type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1 } } });
      let i = 0;
      if (plan.text) {
        sse(res, "content_block_start", { index: i, content_block: { type: "text", text: "" } });
        for (const w of plan.text.match(/.{1,12}/gs)) sse(res, "content_block_delta", { index: i, delta: { type: "text_delta", text: w } });
        sse(res, "content_block_stop", { index: i++ });
      }
      if (plan.tool) {
        sse(res, "content_block_start", { index: i, content_block: { type: "tool_use", id: `toolu_mock_${n}`, name: plan.tool.name, input: {} } });
        sse(res, "content_block_delta", { index: i, delta: { type: "input_json_delta", partial_json: JSON.stringify(plan.tool.input) } });
        sse(res, "content_block_stop", { index: i++ });
      }
      sse(res, "message_delta", { delta: { stop_reason: plan.tool ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 20 } });
      sse(res, "message_stop", {});
      res.end();
    });
  })
  .listen(port, () => console.log(`mock claude on ${port}`));
