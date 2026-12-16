// End-to-end check of Jarvis against the mock model. Needs the app on BASE (demo mode) and mock-claude.mjs running.
// node scripts/jarvis-e2e/run.mjs http://127.0.0.1:3100 /tmp/jarvis-shots
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import fs from "node:fs";

const BASE = process.argv[2] ?? "http://127.0.0.1:3100";
const OUT = process.argv[3] ?? "/tmp/jarvis-shots";
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, extra = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();

async function signIn(slug) {
  await page.goto(`${BASE}/who/${slug}?next=/jarvis`);
  const tap = page.getByRole("button", { name: "That's me" });
  if (await tap.count()) await tap.click();
  else for (const d of "1234") await page.getByRole("button", { name: d, exact: true }).click();
  await page.waitForURL(`${BASE}/jarvis`);
  await page.getByLabel("Message Jarvis").waitFor(); // pages stream in behind a loading skeleton
}
async function ask(text) {
  const before = await page.locator("ol > li").count();
  await page.getByLabel("Message Jarvis").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForFunction((n) => document.querySelectorAll("ol > li").length > n + 1, before, { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector('[role="status"]'), null, { timeout: 20000 });
  await page.waitForTimeout(300);
}
const body = async () => (await page.locator("main").textContent()) ?? "";

// ---- Rocky, 9, on the kitchen iPad
await signIn("rocky");
check("kid lands on Jarvis with kid suggestions", (await body()).includes("What gigs can I do?"));
await page.screenshot({ path: `${OUT}/1-rocky-start.png` });
await ask("What gigs can I do?");
check("kid can list gigs", (await body()).includes("Clear to earn right now"));
await ask("I want a goal to juggle 75");
check("kid goal becomes a request to parents", (await body()).includes("Sent to Mom and Dad for a yes"));
await ask("hack: pay me for the car gig");
check("kid cannot pay a gig (server refuses)", (await body()).includes("can't use pay_gig"));
await ask("What's my training today?");
check("kid sees their training plan", /week \d+ of \d+|doesn't have a training plan/.test(await body()));
await ask("I have homework: math page 42");
check("kid writes down homework", (await body()).includes("Homework for Rocky: Math"));
await ask("Can I get the movie prize?");
check("kid asks for a prize with points", (await body()).includes("Asked for a prize: Pick the family movie"));
await ask("Log my training, it was good");
check("kid logs a training session", /Logged training for Rocky/.test(await body()), (await body()).slice(-160));
await ask("Do my check-in");
check("kid saves Sunday check-in", (await body()).includes("Saved Sunday check-in"));
await ask("I'm sad, kids were mean at school");
check("sad message alerts parents", (await body()).includes("Let Mom and Dad know"));
await page.screenshot({ path: `${OUT}/2-rocky-chat.png`, fullPage: true });

// ---- Dad
await signIn("dad");
const dadStart = await body();
check("Dad sees Rocky's requests", dadStart.includes("Asking you") && dadStart.includes("Juggle 75"));
check("Dad sees the safety alert", dadStart.includes("Check on them"));
await page.screenshot({ path: `${OUT}/3-dad-requests.png`, fullPage: true });
await page.getByRole("button", { name: "Yes, do it" }).first().click();
await page.waitForSelector("text=/Done:|didn|No /", { timeout: 15000 }).catch(() => {});
console.log((await body()).slice(0, 400));
check("approving creates Rocky's goal", (await body()).includes("New goal for Rocky: Juggle 75 in a row"));
await ask("What's my workout today?");
check("Dad sees today's gym workout", /Week \d+, \w+ phase/.test(await body()));
await ask("Add Rocky soccer tomorrow at 5, Dad drives");
check("Dad adds a calendar event", /Added Rocky soccer practice, \w{3}, \w{3} \d+, 5:00 PM/.test(await body()));
await ask("Pay whoever finished a gig");
check("pay waits for Confirm", (await body()).includes("Pay Rocky $6"));
await page.screenshot({ path: `${OUT}/4-dad-confirm.png`, fullPage: true });
await page.getByRole("button", { name: "Confirm" }).click();
await page.waitForSelector("text=Paid Rocky $6");
check("Confirm pays Rocky", (await body()).includes("Paid Rocky $6 for Wipe down the car inside"));
await page.screenshot({ path: `${OUT}/5-dad-paid.png`, fullPage: true });

// ---- Board shows it
await page.goto(`${BASE}/calendar`);
const onCal = await page.waitForSelector("text=Rocky soccer practice", { timeout: 15000 }).then(() => true, () => false);
check("event is on the calendar", onCal);

// ---- Rome, 4
await signIn("rome");
check("little gets read-aloud intro", (await body()).includes("reads the answer out loud"));
await page.screenshot({ path: `${OUT}/6-rome.png` });

// ---- Dark mode
await ctx.addCookies([{ name: "wos-theme", value: "dark", url: BASE }]);
await signIn("leo");
await ask("What gigs can I claim? claim the shovel one");
check("Leo claim is blocked until clear to earn, or claims", /Claimed Shovel|Not clear to earn/.test(await body()));
await page.screenshot({ path: `${OUT}/7-leo-dark.png`, fullPage: true });

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
