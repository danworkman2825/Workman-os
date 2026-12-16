// Jarvis's calendar tools against a local CalDAV server (Radicale), demo mode.
// Setup as in check-calendar-sync.ts, plus a calendar named "Rocky" for dad@icloud.com.
// npx tsx --conditions=react-server scripts/check-calendar-tools.ts
import { calendar } from "@/lib/calendar/data";
import { connectApple } from "@/lib/calendar/sync";
import { toolByName, toolsFor } from "@/lib/agent/tools";
import { store } from "@/lib/store";

const SERVER = "http://127.0.0.1:5232/";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
const plus = (n: number) => { const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function ok(c: unknown, m: string) { if (!c) { console.error("FAIL", m); process.exitCode = 1; } else console.log("ok  ", m); }

(async () => {
  const people = await store.people();
  const dad = people.find((p) => p.slug === "dad")!;
  const rocky = people.find((p) => p.slug === "rocky")!;
  const ctx = (p = dad) => ({ speaker: { ...p, age: null }, people, conversationId: "t" });
  const run = (name: string, input: Record<string, unknown>, p = dad) => toolByName(name)!.run(ctx(p), input);

  await connectApple({ serverUrl: SERVER, username: "dad@icloud.com", password: "x", personId: "dad", label: "Dad's iCloud" });
  const src = await calendar.sources();
  ok(src.find((s) => s.name === "Rocky")?.people.includes("rocky"), "Rocky's calendar tagged to Rocky");
  ok(toolsFor("parent").filter((t) => t.name === "get_calendar").length === 1, "one get_calendar tool (old one replaced)");
  ok(!toolsFor("kid").some((t) => t.name === "update_event"), "kids can't update events");

  const a = await run("add_event", { title: "Rocky futsal", date: plus(2), start_time: "18:00", who: ["Rocky"], location: "Rec center" });
  ok(a.content.includes('Apple calendar "Rocky"'), `single-person event filed in Rocky's calendar: ${a.content}`);
  const b = await run("add_event", { title: "Ski trip", date: plus(5), all_day: true, end_date: plus(7), who: ["Dad", "Mom", "Leo"] });
  ok(b.content.includes('"Workman Family"'), "multi-person event in the shared calendar");
  const g = await run("add_event", { title: "Grandparents pick up", date: plus(3), start_time: "15:15", end_time: "15:45", who: ["Grandma"] });
  ok(g.content.includes("for Grandparents"), "grandma maps to Grandparents");

  const list = await run("get_calendar", { date: plus(2), days: 7 });
  ok(/Rocky futsal \(for Rocky; at Rec center; Apple calendar "Rocky"\)/.test(list.content), "get_calendar shows who, place and calendar");
  ok(list.content.includes(`${plus(5)} to ${plus(7)}, all day: Ski trip`), "multi-day all-day shown with its last day");
  const onlyRocky = await run("get_calendar", { date: plus(2), days: 7, who: ["Rocky"] });
  ok(onlyRocky.content.includes("futsal") && !onlyRocky.content.includes("Ski trip"), "who filter works");

  const id = list.content.split("\n").find((l) => l.includes("Rocky futsal"))!.match(/\[id ([^\]]+)\]/)![1];
  const u = await run("update_event", { event_id: id, start_time: "18:30" });
  ok(u.content.includes(`${plus(2)} 18:30-19:30`), `moved and kept 1h length: ${u.content}`);
  const after = await run("get_calendar", { date: plus(2) });
  ok(after.content.includes("6:30") && after.content.includes("for Rocky"), "move visible, people kept");

  const kid = toolByName("add_event")!;
  const req = await kid.toRequest!(ctx(rocky), { title: "Sleepover", date: plus(4), start_time: "19:00", who: ["Rocky"] });
  ok(req.kind === "event" && req.summary.startsWith("Rocky wants to add"), "kid's add becomes a request");

  const prev = await toolByName("remove_event")!.preview!(ctx(), { event_id: id });
  ok(prev.startsWith('Remove "Rocky futsal"'), "remove preview");
  await run("remove_event", { event_id: id });
  const gone = await run("get_calendar", { date: plus(2) });
  ok(!gone.content.includes("futsal"), "removed from Apple and Workman");

  let bad = "";
  try { await run("add_event", { title: "x", date: "Thursday", start_time: "5pm" }); } catch (e) { bad = (e as Error).message; }
  ok(bad.includes("YYYY") || bad.includes("2026"), "bad date rejected with a hint");
})();
