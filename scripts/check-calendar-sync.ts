// End-to-end check of the Apple Calendar sync engine against a local CalDAV server (Radicale).
// Setup: pip install radicale; run it with auth "none" on 127.0.0.1:5232; create calendars
// "family" (Workman Family) and "work" (Dad Work) for dad@icloud.com, plus a repeating event in work.
// Run in demo mode (no Supabase env): npx tsx --conditions=react-server scripts/check-calendar-sync.ts
import { calendar } from "@/lib/calendar/data";
import { connectApple, createEvent, deleteEvent, syncFamily, updateEvent } from "@/lib/calendar/sync";
import { getObject } from "@/lib/calendar/caldav";

const SERVER = "http://127.0.0.1:5232/";
const range = () => calendar.events(new Date(Date.now() - 2 * 86400000).toISOString(), new Date(Date.now() + 40 * 86400000).toISOString());
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
const plus = (n: number) => { const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function ok(c: unknown, m: string) { if (!c) { console.error("FAIL", m); process.exitCode = 1; } else console.log("ok  ", m); }

(async () => {
  const r = await connectApple({ serverUrl: SERVER, username: "dad@icloud.com", password: "app-pass-1234", personId: "dad", label: "Dad's iCloud" });
  ok(r.calendars === 2, `connected, found ${r.calendars} calendars`);
  const sources = await calendar.sources();
  const fam = sources.find((s) => s.name === "Workman Family")!;
  ok(fam?.isTarget && fam.inFeed, "family calendar picked as target and shared on feed");
  ok(sources.find((s) => s.name === "Dad Work")?.people.includes("dad"), "work calendar tagged to Dad");

  let evs = await range();
  const standups = evs.filter((e) => e.title.startsWith("Shop standup"));
  ok(standups.length >= 9 && standups.length <= 10, `recurring Apple event expanded: ${standups.length}`);
  const moved = evs.find((e) => e.title === "Shop standup (moved)");
  ok(moved && new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", hourCycle: "h23" }).format(new Date(moved.start)) === "10", "exception moved to 10am Denver");
  ok(standups.every((e) => e.people.includes("dad")), "Apple events tagged by calendar owner");

  // create in Apple (target)
  const c1 = await createEvent({ title: "Rocky soccer practice", notes: "Bring water", location: "Fireside Fields", day: plus(1), startTime: "17:30", endDay: plus(1), endTime: "18:45", allDay: false, people: ["rocky", "dad"], rrule: "FREQ=WEEKLY" }, fam.id);
  ok(c1.id && c1.where === "Workman Family", "created in Apple calendar and synced back");
  evs = await range();
  const soccer = evs.filter((e) => e.title === "Rocky soccer practice");
  ok(soccer.length >= 5, `weekly soccer shows ${soccer.length} times`);
  ok(soccer[0].people.join() === "rocky,dad", "people round-trip through X-WORKMAN-PEOPLE");
  ok(new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit" }).format(new Date(soccer[0].start)) === "5:30 PM", "time is 5:30 PM Denver");
  const raw = await getObject({ serverUrl: SERVER, username: "dad@icloud.com", password: "x" }, soccer[0].href!);
  ok(raw.data.includes("TZID=America/Denver") && raw.data.includes("RRULE:FREQ=WEEKLY"), "stored with Denver zone and weekly rule");

  // edit series: move occurrence 2 one day later to 6pm
  await updateEvent(soccer[1], { title: "Rocky soccer", notes: "Bring water", location: "Fireside Fields", day: plus(9), startTime: "18:00", endDay: plus(9), endTime: "19:15", allDay: false, people: ["rocky"], rrule: undefined });
  evs = await range();
  const s2 = evs.filter((e) => e.title === "Rocky soccer");
  ok(s2.length === soccer.length || s2.length === soccer.length - 1, `series renamed: ${s2.length}`);
  ok(s2[0].start.slice(0, 10) >= plus(2) && new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", hour: "numeric", minute: "2-digit" }).format(new Date(s2[0].start)) === "6:00 PM", `series moved a day to 6pm: ${s2[0].start}`);
  ok(s2[0].people.join() === "rocky", "people updated");

  // skip one occurrence
  await deleteEvent(s2[1], "one");
  evs = await range();
  const s3 = evs.filter((e) => e.title === "Rocky soccer");
  ok(s3.length === s2.length - 1 && !s3.some((e) => e.recurrenceId === s2[1].recurrenceId), "one occurrence skipped (EXDATE)");

  // all-day event in Apple
  await createEvent({ title: "Ski trip", notes: null, location: null, day: plus(5), startTime: null, endDay: plus(8), endTime: null, allDay: true, people: [], rrule: null }, fam.id);
  evs = await range();
  const brk = evs.find((e) => e.title === "Ski trip")!;
  ok(brk?.allDay, "all-day event synced")
  ok(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date(brk.start)) === plus(5), "all-day starts on the right Denver day");
  ok(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date(new Date(brk.end!).getTime() - 1)) === plus(8), "all-day ends on the right Denver day");

  // delete whole series
  await deleteEvent(s3[0], "all");
  evs = await range();
  ok(!evs.some((e) => e.title === "Rocky soccer"), "series deleted in Apple");

  // change made directly in Apple shows up
  const before = (await range()).length;
  const res = await fetch(`${SERVER}dad@icloud.com/family/direct.ics`, { method: "PUT", headers: { "content-type": "text/calendar", authorization: "Basic " + Buffer.from("dad@icloud.com:x").toString("base64") }, body: `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VEVENT\r\nUID:direct-1\r\nDTSTAMP:20261201T000000Z\r\nDTSTART:${plus(2).replace(/-/g, "")}T230000Z\r\nDTEND:${plus(2).replace(/-/g, "")}T233000Z\r\nSUMMARY:Goldie piano recital\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n` });
  ok(res.status === 201, "added event directly in 'Apple'");
  const s = await syncFamily();
  ok(s.updated === 0, "within 3 minutes, no refetch");
  const s4 = await syncFamily({ force: true });
  evs = await range();
  ok(evs.length === before + 1 && evs.find((e) => e.title === "Goldie piano recital")?.people.includes("goldie"), `direct Apple change pulled in and tagged Goldie (${s4.updated} updated)`);

  // local event when no target chosen
  const loc = await createEvent({ title: "Family home evening", notes: null, location: null, day: plus(0), startTime: "19:00", endDay: plus(0), endTime: "20:00", allDay: false, people: [], rrule: "FREQ=WEEKLY" }, null);
  evs = await range();
  ok(evs.filter((e) => e.title === "Family home evening").length >= 5 && loc.where === "Workman", "Workman-only weekly event expands");

  // feed
  const token = await calendar.link("feed");
  const feed = await calendar.feed(token);
  ok(feed && feed.some((f) => f.title === "Goldie piano recital") && !feed.some((f) => f.title.startsWith("Shop standup")), "feed has family events, not Dad's work calendar");
  ok((await calendar.feed("nope")) === null, "bad token rejected");
})();
