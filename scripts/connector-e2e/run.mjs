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

const rpc = (method, params, id = 1) => fetch(`${B}/api/mcp`, { method: "POST", headers: { authorization: "Bearer demo", "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id, method, params }) }).then((x) => x.json());
const list = await rpc("tools/list");
const names = list.result.tools.map((t) => t.name);
check("parent tools listed", names.includes("pay_gig") && names.includes("add_event") && names.includes("get_workout"));
check("kid-only tools hidden", !names.includes("ask_parents") && !names.includes("claim_gig") && !names.includes("tell_parents_now"));
check("pay_gig marked destructive", list.result.tools.find((t) => t.name === "pay_gig").annotations.destructiveHint === true);
const ev = await rpc("tools/call", { name: "add_event", arguments: { title: "Connector test", date: "2026-12-20", start_time: "09:30", who: ["Dad"] } });
check("add_event works", /Added "Connector test"/.test(ev.result.content[0].text));
const cal = await rpc("tools/call", { name: "get_calendar", arguments: { date: "2026-12-20" } });
check("event shows on calendar", /Connector test/.test(cal.result.content[0].text), cal.result.content[0].text.slice(0, 80));
// Notes and notifications, for parents' scheduled routines.
check("note tools listed", ["post_note", "send_notification", "list_notes", "clear_note"].every((n) => names.includes(n)));
check("list_notes marked read-only", list.result.tools.find((t) => t.name === "list_notes").annotations.readOnlyHint === true);
const pn = await rpc("tools/call", { name: "post_note", arguments: { for: "Rocky", text: "Soccer at 5:30, cleats by the door", hours: 2 } });
check("post_note works", /Note for Rocky is on the board/.test(pn.result.content[0].text), pn.result.content[0].text);
const noteId = /note id ([^\]]+)\]/.exec(pn.result.content[0].text)?.[1];
const pf = await rpc("tools/call", { name: "post_note", arguments: { for: "everyone", text: "Pizza night, home by 6" } });
check("family note works", /Note for the family/.test(pf.result.content[0].text));
const pz = await rpc("tools/call", { name: "post_note", arguments: { for: "Bob", text: "hi" } });
check("unknown person refused", pz.result.isError === true && /No one named/.test(pz.result.content[0].text));
const sp = await rpc("tools/call", { name: "send_notification", arguments: { to: ["kids"], title: "Leaving in 10" } });
check("send_notification works", /Sent "Leaving in 10" to Leo, Rocky, Goldie, Rome/.test(sp.result.content[0].text), sp.result.content[0].text);
const ln = await rpc("tools/call", { name: "list_notes", arguments: {} });
check("list_notes shows both", /Soccer at 5:30/.test(ln.result.content[0].text) && /Pizza night/.test(ln.result.content[0].text));
const board = await fetch(`${B}/`).then((x) => x.text());
check("notes on the kitchen board", board.includes("Soccer at 5:30") && board.includes("For Rocky") && board.includes("Pizza night"));
const cn = await rpc("tools/call", { name: "clear_note", arguments: { note_id: noteId } });
check("clear_note works", /taken down/.test(cn.result.content[0].text));
const board2 = await fetch(`${B}/`).then((x) => x.text());
check("cleared note gone from board", !board2.includes("Soccer at 5:30") && board2.includes("Pizza night"));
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
const evil = new URLSearchParams({ ...Object.fromEntries(q), redirect_uri: "https://evil.example/cb" });
await page.goto(`${B}/oauth/authorize?${evil}`);
check("unknown redirect refused", (await page.textContent("main")).includes("Only ChatGPT and Claude"));
await page.goto(`${B}/oauth/authorize?${q}`);
const nav = page.waitForRequest((req) => req.url().startsWith("https://chatgpt.com/"), { timeout: 10000 });
await page.click("text=Cancel");
const deny = new URL((await nav).url());
check("cancel returns access_denied with state and iss", deny.searchParams.get("error") === "access_denied" && deny.searchParams.get("state") === "s1" && deny.searchParams.get("iss") === B);
await browser.close();
console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
