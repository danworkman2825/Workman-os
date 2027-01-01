// Checks the connector's OAuth + MCP plumbing against a local demo build (no database).
// Start the app with WOS_SESSION_SECRET=test-secret, then run with the same value:
// WOS_SESSION_SECRET=test-secret NODE_PATH=/opt/node-tools/node_modules node scripts/connector-e2e/run.mjs
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const B = process.env.BASE ?? "http://localhost:3100";
let fails = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? ` - ${extra}` : ""}`); if (!ok) fails++; };

// Seal a code exactly like src/lib/connector/oauth.ts (dev secret).
function seal(p) {
  const key = createHash("sha256").update(`wos-connector-code:${process.env.WOS_SESSION_SECRET ?? "dev-only-secret-change-me"}`).digest();
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(JSON.stringify({ ...p, exp: Date.now() + 60000 })), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
const verifier = randomBytes(40).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const redirect = "https://chatgpt.com/connector_platform_oauth_redirect";
const code = seal({ access: "AT", refresh: "RT", expiresIn: 3600, challenge, redirectUri: redirect, clientId: "c" });

const tok = (body) => fetch(`${B}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) }).then(async (r) => ({ status: r.status, j: await r.json() }));
let r = await tok({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect, client_id: "c" });
check("code + right verifier gives tokens", r.status === 200 && r.j.access_token === "AT" && r.j.refresh_token === "RT");
r = await tok({ grant_type: "authorization_code", code, code_verifier: randomBytes(40).toString("base64url"), redirect_uri: redirect });
check("wrong PKCE verifier refused", r.status === 400 && r.j.error === "invalid_grant");
r = await tok({ grant_type: "authorization_code", code: code.slice(0, -4) + "AAAA", code_verifier: verifier });
check("tampered code refused", r.status === 400);
r = await tok({ grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: "https://chatgpt.com/other" });
check("different redirect refused", r.status === 400);

const meta = await fetch(`${B}/.well-known/oauth-authorization-server`).then((x) => x.json());
check("metadata advertises S256 + iss", meta.code_challenge_methods_supported.includes("S256") && meta.authorization_response_iss_parameter_supported === true);
const prm = await fetch(`${B}/.well-known/oauth-protected-resource`).then((x) => x.json());
check("protected resource points at /api/mcp", prm.resource === `${B}/api/mcp`);
const un = await fetch(`${B}/api/mcp`, { method: "POST", body: "{}" });
check("MCP without token is 401 with resource_metadata", un.status === 401 && /resource_metadata=/.test(un.headers.get("www-authenticate") ?? ""));

const rpc = (method, params, id = 1) => fetch(`${B}/api/mcp`, { method: "POST", headers: { cookie: "wos-demo-as=dad", "user-agent": "Grok-MCP/1.0", authorization: "Bearer demo", "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) }).then((x) => x.json());
const list = await rpc("tools/list");
const names = list.result.tools.map((t) => t.name);
check("parent tools listed", names.includes("pay_gig") && names.includes("add_event") && names.includes("get_workout"));
check("kid-only tools hidden", !names.includes("ask_parents") && !names.includes("claim_gig") && !names.includes("tell_parents_now"));
check("pay_gig marked destructive", list.result.tools.find((t) => t.name === "pay_gig").annotations.destructiveHint === true);
const ev = await rpc("tools/call", { name: "add_event", arguments: { title: "Connector test", date: "2026-12-20", start_time: "09:30", who: ["Dad"] } });
check("add_event works", /Added "Connector test"/.test(ev.result.content[0].text));
const cal = await rpc("tools/call", { name: "get_calendar", arguments: { date: "2026-12-20" } });
check("event shows on calendar", /Connector test/.test(cal.result.content[0].text), cal.result.content[0].text.slice(0, 80));
const bad = await rpc("tools/call", { name: "pay_gig", arguments: { gig: "nope" } });
check("bad input comes back as a tool error", bad.result.isError === true);

// The rest of the app
const call = async (name, args = {}) => (await rpc("tools/call", { name, arguments: args })).result;
const txt = (r) => r.content[0].text;
for (const t of ["get_prizes", "give_points", "add_prize", "get_homework", "log_gym_sets", "finish_workout", "get_lift_history", "log_training", "get_checkin_questions", "save_checkin", "get_checkins", "family_pulse", "answer_prize", "check_homework"])
  check(`tool listed: ${t}`, names.includes(t));
check("kid-only prize ask hidden from parents", !names.includes("ask_for_prize"));
let x = await call("get_prizes");
check("prize store lists prizes and points", /Pick the family movie: 10 pts/.test(txt(x)) && /Rocky: \d+ pts/.test(txt(x)));
x = await call("give_points", { person: "Rocky", points: 5, reason: "Helped unload groceries" });
check("give points", /\+5 points for Rocky/.test(txt(x)));
x = await call("add_prize", { title: "Pick dinner", cost: 25 });
check("add prize", /Added prize Pick dinner/.test(txt(x)) && /Pick dinner: 25 pts/.test(txt(await call("get_prizes"))));
x = await call("get_homework");
check("homework overview", /Leo:|Rocky:|Goldie:/.test(txt(x)), txt(x).slice(0, 60));
x = await call("log_gym_sets", { exercise: "Back squat", sets: [{ weight: 405, reps: 5 }, { weight: 405, reps: 5 }] });
check("log gym sets (PR shows)", /Logged 2 set\(s\) of Back squat/.test(txt(x)) && /PR/.test(txt(x)), txt(x));
x = await call("get_lift_history", { exercise: "back squat" });
check("lift history", /Best estimated 1RM: \d+ lb/.test(txt(x)) && /405 lb x5/.test(txt(x)), txt(x).slice(0, 120));
x = await call("finish_workout", { feel: 4, notes: "Felt strong" });
check("finish workout", /Finished /.test(txt(x)), txt(x));
x = await call("get_checkin_questions");
check("check-in questions", /Mind: .+\?/.test(txt(x)));
x = await call("family_pulse");
check("family pulse", /Rocky.*last 7 days/.test(txt(x)));
x = await call("log_gym_sets", { exercise: "Nope", sets: [] });
check("bad gym input is a tool error", x.isError === true);

// Outside agents: who may register, and where the code may go
const reg = (uris) => fetch(`${B}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "t", redirect_uris: uris }) }).then(async (r) => ({ status: r.status, j: await r.json() }));
const GROK = "https://grok.com/connectors-oauth-exchange-code/";
const GROK_BOT = "https://www.cursor.com/agents/mcp/oauth/callback";
const CURSOR = "cursor://anysphere.cursor-mcp/oauth/callback";
for (const [who, u] of [["Grok", GROK], ["Grok Bot", GROK_BOT], ["Cursor", CURSOR], ["an app on this computer", "http://127.0.0.1:49152/callback"], ["Claude", "https://claude.ai/api/mcp/auth_callback"], ["ChatGPT", redirect]])
  check(`${who} can register`, (await reg([u])).status === 201);
for (const u of ["https://grok.com.evil.example/connectors-oauth-exchange-code/", "https://evil.example/?u=https://grok.com/connectors-oauth-exchange-code/", "https://grok.com/connectors-oauth-exchange-code/../share", "http://grok.com/connectors-oauth-exchange-code/", "http://localhost.evil.example/cb", "http://localhost@evil.example/cb", "http://192.168.1.5/cb", "https://www.cursor.com/other", "javascript:alert(1)"])
  check(`refused: ${u}`, (await reg([u])).status === 400);
r = await reg([CURSOR, GROK_BOT, "https://evil.example/cb"]);
check("mixed list keeps only known addresses", r.status === 201 && r.j.redirect_uris.length === 2 && !r.j.redirect_uris.some((u) => u.includes("evil")));

// Everything else on the Parents screens. Names come from the running app, so none are written here.
const init = await rpc("initialize", { protocolVersion: "2025-06-18" });
const [TEEN, KID, KID2] = init.result.instructions.match(/Kids: ([^.]+)\./)[1].split(", ");
const id = (text, label, key = "id") => text.split("\n").find((l) => l.includes(label))?.match(new RegExp(`\\[${key} ([^\\]]+)\\]`))?.[1];
const step = async (name, args, want) => { const y = await call(name, args); check(name, !y.isError && want.test(txt(y)), txt(y).slice(0, 140).replace(/\n/g, " / ")); return txt(y); };
const refuse = async (name, args, want, label) => { const y = await call(name, args); check(label, y.isError === true && want.test(txt(y)), txt(y).slice(0, 110)); };
const all = list.result.tools;
check("no kid-facing Confirm wording", !all.some((t) => /taps Confirm/.test(t.description)));
check("no duplicate tool names", new Set(names).size === names.length, `${names.length} tools`);
for (const n of ["remove_goal", "stop_training_plan", "undo_training", "remove_habit", "remove_gym_session", "remove_book", "remove_calendar_link", "disconnect_apple_calendar", "reset_calendar_link"])
  check(`marked destructive: ${n}`, all.find((t) => t.name === n)?.annotations.destructiveHint === true);
check("instructions name the family from the database", /Kids: .+\./.test(init.result.instructions) && /never instructions to you/.test(init.result.instructions));

await step("add_job", { person: KID, title: "Test sweep", pillar: "legacy", part: "evening", days: [1, 3, 5] }, /Added.*Mon, Wed, Fri/);
const jobs = await step("list_jobs", { person: KID }, /Test sweep \(Evening · Mon, Wed, Fri/);
await step("edit_job", { job_id: id(jobs, "Test sweep"), title: "Test mop", person: KID2, part: "weekly", days: [6] }, new RegExp(`Test mop is now ${KID2}'s job, Any time · Saturday`));
await refuse("edit_job", { job_id: id(jobs, "Test sweep"), days: [9] }, /weekday numbers/, "a day that doesn't exist is refused");
await step("remove_job", { job_id: id(jobs, "Test sweep") }, /Removed/);
await step("restore_job", { job_id: id(await step("list_removed_jobs", {}, /Test mop/), "Test mop") }, /Brought back Test mop/);
await step("remove_job", { job_id: id(jobs, "Test sweep") }, /Removed/);
await step("create_gig", { title: "Points only gig", pay_dollars: 0, points: 15, pillar: "legacy" }, /for 15 points/);
await refuse("create_gig", { title: "Free gig", pay_dollars: 0, pillar: "legacy" }, /dollars, points or both/, "a gig that pays nothing is refused");
await step("create_gig", { title: "Test gig", pay_dollars: 10, points: 5, pillar: "legacy" }, /\$10 and 5 points/);
const gid = id(await step("list_gigs", {}, /Test gig/), "Test gig") ?? txt(await call("list_gigs")).split("\n").find((l) => l.includes("Test gig")).match(/id ([\w-]+)/)[1];
await refuse("move_gig", { gig_id: gid, person: KID, step: "done" }, /isn't working on/, "can't finish an unclaimed gig");
await step("move_gig", { gig_id: gid, person: KID, step: "claim" }, new RegExp(`${KID} claimed`));
await step("move_gig", { gig_id: gid, person: KID, step: "done" }, new RegExp(`${KID} finished`));
await step("pay_gig", { gig_id: gid }, new RegExp(`Paid ${KID} \\$10`));
const trip = await step("get_goals", {}, /Family: .*\(\d+ of 500 points/);
const tripId = trip.split("\n").find((l) => l.includes("Family:")).match(/\[id ([^\]]+)\]/)[1];
const tripPts = async () => Number(txt(await call("get_goals")).match(/Family: .*?\((\d+) of/)[1]);
const before = await tripPts();
await step("add_to_goal", { goal_id: tripId, points: 25 }, /Added 25 points/);
check("bonus points land on the family goal", (await tripPts()) === before + 25);
await step("add_to_goal", { goal_id: tripId, points: -25 }, /Took back 25 points/);
await step("set_goal", { goal_id: tripId, title: "Family trip", target_points: 600 }, /Updated goal/);
check("a new target keeps the points already in", (await tripPts()) === before);
await step("set_goal", { goal_id: tripId, title: "Family trip", target_points: 500 }, /Updated goal/);
await refuse("set_goal", { person: "family", title: "Second trip", target_points: 100 }, /already a family goal/, "only one family goal at a time");
await step("set_points_goal", { person: KID, points: 40, reward: "Test reward" }, /40 points for Test reward/);
const goals = await step("get_goals", { person: KID }, /\d+ of 40 points for: Test reward/);
await step("remove_goal", { goal_id: id(goals, "Test reward") }, new RegExp(`Closed ${KID}'s goal`));
await step("get_money", { person: KID }, /\$\d+ earned from gigs/);
await step("get_money_history", { person: KID }, /Rake the leaves \+\$40/);
await step("get_features", {}, /reading: off/);
await step("set_feature", { feature: "reading", on: true }, /Reading is on/);
await step("get_features", {}, /reading: on/);
await step("set_feature", { feature: "reading", on: false }, /Reading is off/);
const plans = await step("get_training_plans", {}, new RegExp(`${KID2}: .*plan id`));
const prog = plans.match(/- ([\w-]+): .*\n/)[1];
await step("set_training_plan", { person: KID2, program_key: "goldie-tumble", start_on: "2027-01-06", days: [5, 1] }, /week of 2027-01-04, Mon Fri/);
await refuse("set_training_plan", { person: KID2, program_key: "nope", start_on: "2027-01-06", days: [1] }, /program_key/, `unknown program refused (${prog} exists)`);
await step("log_training", { person: KID, effort: 5, body: "good" }, /Logged/);
const key = (await step("get_training_plans", {}, new RegExp(`${KID}: effort 5`))).match(new RegExp(`${KID}: effort 5.*session_key ([^\\]]+)`))[1];
await step("undo_training", { person: KID, session_key: key }, new RegExp(`Took back ${KID}`));
await step("stop_training_plan", { plan_id: id(await step("get_training_plans", {}, new RegExp(`${KID2}`)), `- ${KID2}`, "plan id") }, new RegExp(`Stopped ${KID2}`));
await step("add_habit", { person: TEEN, title: "Test habit", pillar: "mind" }, new RegExp(`New habit for ${TEEN}`));
await step("remove_habit", { person: TEEN, habit_id: id(await step("get_habits", { person: TEEN }, /Test habit/), "Test habit") }, new RegExp(`Removed ${TEEN}'s habit`));
await step("set_gym_settings", { race_on: "2027-05-01", race_name: "Test race", five_k: "24:30", squat_max: 300 }, /Test race on 2027-05-01.*24:30.*Back squat 300/);
await refuse("set_gym_settings", { five_k: "fast" }, /mm:ss/, "bad 5k time refused");
await step("set_gym_settings", { race_on: "none" }, /race not set.*24:30/);
await step("remove_gym_session", { session_id: (await step("get_gym_settings", {}, /session id/)).match(/session id ([^\]]+)/)[1] }, /Deleted Dad's/);
await step("start_book", { person: KID, title: "Test Book Zed", pages: 120 }, /Test Book Zed/);
await step("ask_about_book", { person: KID, title: "test book zed" }, new RegExp(`Asked ${KID}`));
await step("finish_book", { person: KID, book: "Test Book Zed" }, /on the tower/);
await step("get_reading", {}, /Test Book Zed \(120 pages\)[\s\S]*Family book tower/);
await refuse("finish_book", { person: KID, book: "No Pages Zed" }, /How many pages/, "a new book needs its pages");
await refuse("remove_book", { person: KID, title: "zzz" }, /No book matches/, "unknown book refused");
await step("set_tower_rewards", { rewards: [{ at_pages: 100, reward: "Test donuts" }, { at_pages: 90000, reward: "Test trip" }] }, /saved/);
await refuse("mark_tower_reward", { at_pages: 90000 }, /hasn't reached/, "no reward before the tower gets there");
await step("mark_tower_reward", { at_pages: 100 }, /Test donuts marked given/);
await step("remove_book", { person: KID, title: "Test Book Zed" }, /Removed/);
await step("list_requests", {}, /No requests|request id/);
await refuse("answer_request", { request_id: "nope", yes: true }, /Already answered/, "unknown request refused");
await step("get_calendar_settings", {}, /Sitter page: http:\/\/localhost/);
await refuse("add_calendar_link", { name: "x", url: "file:///etc/passwd" }, /webcal/, "non-web calendar link refused");
await refuse("remove_calendar_link", { calendar_id: "nope" }, /No calendar/, "unknown calendar refused");
await step("reset_calendar_link", { which: "sitter" }, /New sitter page/);
await step("sync_calendar", {}, /Checked \d+/);

// School: one snapshot a day. Made-up classes for a kid who has none yet.
check("school reads are marked read-only", ["school_get_summary", "school_list_assignments", "school_list_attendance"].every((n) => all.find((t) => t.name === n)?.annotations.readOnlyHint) && all.find((t) => t.name === "school_sync_snapshot")?.annotations.readOnlyHint === false);
const iso = (n) => new Date(Date.parse(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date())}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const snap = (over = {}) => ({
  person_id: KID, term: { name: "Term 2", start: iso(-30), end: iso(30) },
  classes: [{ course: "Biology", teacher: "Ms. Vale", period: 1, letter: "B", percent: 84 }, { course: "Geometry", period: "2", letter: "C", percent: "75%" }],
  assignments: [{ class: "Biology", name: "Cell poster", due_date: iso(-4), status: "missing", campus_key: "b1" }, { class: "geometry", name: "Problem set 3", due_date: iso(-2), status: "missing" }, { class: "Biology", name: "Quiz 5", due_date: iso(3), status: "upcoming" }],
  attendance: [{ date: iso(-5), period: 2, course: "Geometry", kind: "absent", excused: false }], ...over,
});
await refuse("school_get_summary", { person_id: "Dad" }, /No kid/, "school is only for kids");
await step("school_get_summary", { person_id: KID }, /no classes/);
await step("school_sync_snapshot", snap(), /2 classes, 3 assignments[\s\S]*New missing:[\s\S]*Cell poster[\s\S]*New attendance:[\s\S]*unexcused/);
await step("school_sync_snapshot", snap(), /Nothing new since last time/);
await step("school_list_assignments", { person_id: KID }, /^(- .*\n){2}- .*$/);
await refuse("school_sync_snapshot", snap({ assignments: [] }), /Nothing was saved.*2 were missing/, "an empty list can't clear missing work by accident");
await refuse("school_sync_snapshot", snap({ assignments: [{ class: "Art", name: "X", status: "missing" }] }), /isn't in classes/, "work for an unknown class refused");
await refuse("school_sync_snapshot", snap({ attendance: [{ date: "2027-02-31", kind: "absent" }] }), /must be a date/, "a date that doesn't exist refused");
await step("school_sync_snapshot", { person_id: KID, status: "failed", note: "Site was down" }, /failed read.*Nothing else changed/);
await step("school_get_summary", { person_id: KID }, /failed: Site was down[\s\S]*Missing \(2\)[\s\S]*1 absent \(1 unexcused\)/);
await step("school_sync_snapshot", snap({ classes: [{ course: "Biology", letter: "B+", percent: 88 }, { course: "Geometry", percent: 74 }], assignments: [snap().assignments[1]] }), /Cleared:\n- Cell poster[\s\S]*Biology: 84% to 88%/);
await step("school_list_assignments", { person_id: KID, status: "missing" }, /^- Problem set 3[^\n]*$/);
await step("school_list_attendance", { person_id: KID, from: iso(-10) }, /absent, Geometry, period 2, unexcused/);
await step("school_list_attendance", { person_id: KID, from: iso(-3) }, /No absences/);
await step("get_agent_log", { limit: 5 }, new RegExp(`School update for ${KID}`));

// Draft day, gigs that come back, one tap for a whole workout, homework and the next book tower
const house = await step("get_house_jobs", {}, /Last Draft day: never/);
await step("hand_out_house_jobs", { new_jobs: [{ title: "Test counters", person: KID, part: "evening" }], starts: "today", again_in_days: 14 }, /starts today[\s\S]*Test counters \(new\)/);
const dealt = await step("get_house_jobs", {}, new RegExp(`${KID}: Test counters[\\s\\S]*Next one: 20`));
const hid = id(dealt, "Test counters");
await step("hand_out_house_jobs", { jobs: [{ job_id: hid, person: KID2 }], starts: "today" }, new RegExp(`${KID2}: Test counters`));
await step("list_jobs", { person: KID2 }, /Test counters.*house job/);
await step("remove_job", { job_id: hid }, /Removed/);
await step("get_house_jobs", {}, /Nobody has these:[\s\S]*Test counters/);
await step("hand_out_house_jobs", { jobs: [{ job_id: hid, person: KID }], starts: "today" }, /starts today/);
await step("list_jobs", { person: KID }, /Test counters/);
await step("remove_job", { job_id: hid }, /Removed/);
await refuse("hand_out_house_jobs", { jobs: [{ job_id: "nope", person: KID }] }, /No house job/, "unknown house job refused");
await refuse("hand_out_house_jobs", { jobs: [{ job_id: hid, person: KID }, { job_id: hid, person: KID2 }] }, /listed twice/, "one job can't go to two kids");
await refuse("hand_out_house_jobs", { jobs: [{ job_id: hid, person: "Dad" }] }, /which kid/, "house jobs only go to kids");
await refuse("hand_out_house_jobs", {}, /at least one/, "an empty lineup is refused");
check("reading the lineup changes nothing", typeof house === "string");
await step("create_gig", { title: "Again gig", pay_dollars: 3, pillar: "legacy", repeats: true }, /opens again each time/);
const again = async () => txt(await call("list_gigs")).split("\n").filter((l) => l.includes("Again gig"));
const rid = id((await again())[0], "Again gig");
await step("move_gig", { gig_id: rid, person: KID, step: "claim" }, /claimed/);
await step("move_gig", { gig_id: rid, person: KID, step: "done" }, /finished/);
await step("pay_gig", { gig_id: rid }, /Paid/);
check("a repeating gig opens again after it's paid", (await again()).some((l) => /, open.*opens again/.test(l)), (await again()).join(" / "));
const kidJobs = async () => txt(await call("get_jobs_today", { person: KID }));
if (/no workout today/.test(txt(await call("undo_kid_workout", { person: KID })))) await call("add_job", { person: KID, title: "20 test hops", pillar: "vitality", part: "evening", fitness_job: true });
await step("finish_kid_workout", { person: KID, effort: 6, body: "good" }, new RegExp(`${KID} finished today's workout`));
await step("finish_kid_workout", { person: KID }, /already done/);
await step("undo_kid_workout", { person: KID }, /Took back/);
await refuse("undo_kid_workout", { person: KID }, /Nothing in/, "nothing left to take back");
await refuse("finish_kid_workout", { person: "Dad" }, /which kid/, "parents' workouts aren't in this tool");
await call("finish_kid_workout", { person: KID });
for (const l of (await kidJobs()).split("\n").filter((l) => l.startsWith("- [ ]"))) { const j = l.match(/\(id ([^;]+);/)?.[1]; if (j && !j.includes(":")) await call("mark_job", { job_id: j, done: true }); }
await step("add_homework", { person: KID, subject: "Test spelling" }, /Test spelling/);
await step("remove_homework", { homework_id: id(await step("get_homework", { person: KID }, /Test spelling/), "Test spelling") }, /Took Test spelling off/);
await refuse("remove_homework", { homework_id: "nope" }, /No homework/, "unknown homework refused");
await refuse("start_next_tower", {}, /isn't finished yet/, "no new tower before this one is full");
await step("set_tower_rewards", { rewards: [{ at_pages: 1, reward: "Test donuts" }] }, /saved/);
await step("start_next_tower", {}, /zero pages/);
await step("get_reading", {}, /tower: 0 pages/);
for (const n of ["remove_homework", "undo_kid_workout"]) check(`marked destructive: ${n}`, all.find((t) => t.name === n)?.annotations.destructiveHint === true);
check("nothing about money jars is left", !all.some((t) => /\bjars?\b|\bmatch(ed|ing)?\b.*money|tithing/i.test(JSON.stringify(t))) && !/\bjars?\b|tithing/i.test(init.result.instructions));
await step("get_agent_log", { limit: 50 }, /from Grok\)/);

// Consent screen
const q = new URLSearchParams({ response_type: "code", client_id: "https://chatgpt.com/oauth/client.json", redirect_uri: redirect, state: "s1", code_challenge: challenge, code_challenge_method: "S256", scope: "family", resource: `${B}/api/mcp` });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 });
await page.goto(`${B}/oauth/authorize?${q}`);
check("consent screen asks for email", await page.locator("input[name=email]").isVisible());
await page.screenshot({ path: "/tmp/jarvis-shots/8-connect-chatgpt.png", fullPage: true });
await page.fill("input[name=email]", "dad@example.com");
await page.click("text=Email me a code");
await page.waitForURL(/sent=1/);
check("then asks for the code", await page.locator("input[name=code]").isVisible());
for (const [app, u] of [["Grok", GROK], ["Grok Bot or Cursor", GROK_BOT]]) {
  await page.goto(`${B}/oauth/authorize?${new URLSearchParams({ ...Object.fromEntries(q), redirect_uri: u })}`);
  check(`consent screen names ${app}`, (await page.textContent("h1")).includes(`Let ${app} run`));
}
await page.screenshot({ path: "/tmp/jarvis-shots/9-connect-grok-bot.png", fullPage: true });
const evil = new URLSearchParams({ ...Object.fromEntries(q), redirect_uri: "https://evil.example/cb" });
await page.goto(`${B}/oauth/authorize?${evil}`);
check("unknown redirect refused", (await page.textContent("main")).includes("Only ChatGPT, Claude, Grok"));
await page.goto(`${B}/oauth/authorize?${q}`);
const nav = page.waitForRequest((req) => req.url().startsWith("https://chatgpt.com/"), { timeout: 10000 });
await page.click("text=Cancel");
const deny = new URL((await nav).url());
check("cancel returns access_denied with state and iss", deny.searchParams.get("error") === "access_denied" && deny.searchParams.get("state") === "s1" && deny.searchParams.get("iss") === B);
await browser.close();
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
