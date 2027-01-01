// What one day's school sync saves and reports, with no database.
// npx tsx scripts/check-school-sync.ts
import { planSync, SnapshotError, type Known, type Plan, type Snapshot } from "@/lib/school-sync";

function ok(c: unknown, m: string) { if (!c) { console.error("FAIL", m); process.exitCode = 1; } else console.log("ok  ", m); }
function refused(fn: () => unknown, m: string) { try { fn(); ok(false, m); } catch (e) { ok(e instanceof SnapshotError, m); } }

let n = 0;
let day = 10;
let points = 0;
let known: Known = { classes: [], work: [], attendance: [] };
/** Plan a day and save it, the way the database does. */
function sync(over: Partial<Snapshot>, dry = false): Plan {
  const today = `2027-01-${String(day).padStart(2, "0")}`;
  const p = planSync("kid", { term: { name: "Term 2", start: "2026-11-01", end: null }, status: "ok", classes: [{ key: null, course: "Biology", percent: 80, letter: "B-" }, { key: null, course: "Art", percent: 95, letter: "A" }], summary: null, note: null, confirmedEmpty: false, ...over }, structuredClone(known), { now: new Date(`${today}T20:00:00Z`), today, points, newId: () => `id${++n}` });
  if (dry) return p;
  const put = <T extends { id: string }>(a: T[], b: T[]) => [...a.filter((x) => !b.some((y) => y.id === x.id)), ...b];
  const classes = put(known.classes, p.classes);
  const away = new Set(classes.filter((c) => c.archived).map((c) => c.id));
  known = { classes, work: put(known.work, p.work).map((w) => (away.has(w.classId) ? { ...w, archived: true } : w)), attendance: put(known.attendance, p.attendance) };
  return p;
}
const work = (name: string, status: "missing" | "upcoming" | "graded" | "late" | "turned_in", x: { key?: string; score?: number; course?: string } = {}) => ({ key: x.key ?? null, course: x.course ?? "Biology", period: null, name, dueOn: "2027-01-08", status, score: x.score ?? null, possible: 10 });
const get = (name: string) => known.work.find((w) => w.name === name)!;

let p = sync({ assignments: [work("Lab", "missing", { key: "k1" }), work("Essay", "upcoming"), work("Poster", "missing")] });
ok(p.changes.newMissing.length === 2 && known.work.length === 3 && p.history.length === 2, "first sync saves everything");
p = sync({ assignments: [work("Lab", "missing", { key: "k1" }), work("Essay", "upcoming"), work("Poster", "missing")] });
ok(known.work.length === 3 && known.classes.length === 2 && p.sync.summary === "Nothing new", "same day again: no duplicates, nothing new");
p = sync({ assignments: [work("Lab", "missing"), work("Essay", "upcoming"), work("poster ", "missing", { key: "k9" })] });
ok(known.work.length === 3 && !p.changes.newMissing.length, "a key that comes and goes still matches the same work");

day++;
get("Lab").kidSaysDone = true;
p = sync({ status: "partial", assignments: [] });
ok(!p.changes.resolved.length && get("Lab").status === "missing", "a partial read clears nothing");
p = sync({ status: "failed", classes: [] });
ok(!p.classes.length && !p.work.length && p.sync.status === "failed", "a failed read only logs");
refused(() => sync({ classes: [] }, true), "no classes is refused");
refused(() => sync({ assignments: [] }, true), "an empty list with missing work is refused");
ok(sync({ assignments: [], confirmedEmpty: true }, true).changes.resolved.length === 2, "unless it's confirmed");

points = 5;
p = sync({ assignments: [work("Lab", "graded", { key: "k1", score: 9 }), work("poster", "graded", { score: 0 })] });
ok(p.changes.resolved.length === 2 && p.points.length === 1 && p.points[0].delta === 5, "cleared work earns points once, a zero earns none");
ok(get("Lab").resolvedAt && get("Essay").resolvedAt && get("Essay").status === "upcoming", "gone or graded work is closed");
p = sync({ assignments: [work("Lab", "missing", { key: "k1" })] });
ok(p.changes.newMissing.length === 1 && !get("Lab").resolvedAt && !get("Lab").kidSaysDone, "work that comes back is open again and untapped");
p = sync({ assignments: [], confirmedEmpty: true });
ok(p.changes.resolved.length === 1 && !p.points.length && get("Lab").status === "turned_in", "and doesn't pay twice");

day++;
p = sync({ classes: [{ key: null, course: "Biology", percent: 83 }, { key: null, course: "Art", percent: 93.5 }], attendance: [{ key: null, onDate: "2027-01-11", period: "1", course: "Art", kind: "absent", excused: "unknown", note: null }] });
ok(p.changes.gradeMoves.length === 1 && p.changes.gradeMoves[0].course === "Biology", "3 points is a move, 1.5 isn't");
ok(known.classes.find((c) => c.courseName === "Biology")!.letter === "B-", "a field left out keeps what we had");
p = sync({ attendance: [{ key: null, onDate: "2027-01-11", period: "1", course: "Art", kind: "absent", excused: "true", note: "Dentist" }] });
ok(!p.changes.newAttendance.length && known.attendance.length === 1 && known.attendance[0].excused === "true", "an excuse updates the same absence");

p = sync({ classes: [{ key: null, course: "Biology", percent: 80 }] });
ok(p.changes.notRead[0] === "Art" && !p.changes.archived.length, "a class missing one day is kept");
day += 9;
p = sync({ classes: [{ key: null, course: "Biology", percent: 80 }] });
ok(p.changes.archived.length === 1, "after a week away it's put away");
p = sync({ term: { name: "Term 3", start: "2027-01-19", end: null }, assignments: [] });
ok(p.changes.archived.length === 1 && known.work.every((w) => w.archived) && known.classes.filter((c) => !c.archived).length === 2, "a new term puts the old one away");
sync({ term: { name: "term 2", start: null, end: null } });
ok(known.classes.length === 4, "going back to a term reuses its classes");
refused(() => sync({ classes: [{ key: null, course: "Gym" }, { key: null, course: "Gym" }] }, true), "two classes with one name need periods");
p = sync({ classes: [{ key: null, course: "Gym", period: "1" }, { key: null, course: "Gym", period: "2" }] }, true);
ok(new Set(p.classes.filter((c) => !c.archived).map((c) => c.campusKey)).size === 2, "and then stay apart");
