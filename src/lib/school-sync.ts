import type { Attendance, GradePoint, SchoolClass, SchoolWork, SyncLog, WorkStatus } from "./types";

/**
 * Works out one day's school sync: which rows to save and what changed since last time.
 * No database in here, so the demo and the real app share it and it can be tested on its own
 * (scripts/check-school-sync.ts).
 */
export type Snapshot = {
  term: { name: string; start: string | null; end: string | null };
  status: "ok" | "partial" | "failed";
  /** undefined = not read this time, keep what we have. null = the school shows it blank. */
  classes: { key: string | null; course: string; teacher?: string | null; period?: string | null; letter?: string | null; percent?: number | null }[];
  assignments?: { key: string | null; course: string; period: string | null; name: string; dueOn: string | null; status: WorkStatus; score: number | null; possible: number | null }[];
  attendance?: { key: string | null; onDate: string; period: string | null; course: string | null; kind: Attendance["kind"]; excused: Attendance["excused"]; note: string | null }[];
  summary: string | null;
  note: string | null;
  /** The parent's agent checked that the school really lists no work. */
  confirmedEmpty: boolean;
};

export type Known = { classes: SchoolClass[]; work: SchoolWork[]; attendance: Attendance[] };

export type Changes = {
  newMissing: { name: string; course: string; dueOn: string | null }[];
  resolved: { name: string; course: string; points: number }[];
  gradeMoves: { course: string; from: number; to: number }[];
  newAttendance: Attendance[];
  /** Classes put away because the term ended or they stopped showing up. */
  archived: string[];
  /** Classes we have that weren't in this read. Nothing about them was changed. */
  notRead: string[];
};

export type Plan = {
  classes: SchoolClass[];
  work: SchoolWork[];
  attendance: Attendance[];
  history: GradePoint[];
  points: { delta: number; reason: string }[];
  sync: Omit<SyncLog, "id">;
  changes: Changes;
};

export class SnapshotError extends Error {}

/** Still something to do. Late means it was handed in late, so it's no longer open. */
export const isOpen = (s: WorkStatus) => s === "missing" || s === "upcoming";
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const same = (a: string | null | undefined, b: string | null | undefined) => slug(a ?? "") === slug(b ?? "");
/** A class that hasn't shown up for this long was dropped. */
const DROPPED_MS = 7 * 864e5;

export function planSync(personId: string, snap: Snapshot, known: Known, opts: { now: Date; today: string; points: number; newId: () => string }): Plan {
  const at = opts.now.toISOString();
  const changes: Changes = { newMissing: [], resolved: [], gradeMoves: [], newAttendance: [], archived: [], notRead: [] };
  const plan: Plan = { classes: [], work: [], attendance: [], history: [], points: [], changes, sync: { personId, syncedAt: at, source: "infinite_campus", status: snap.status, note: snap.note, summary: snap.summary } };
  if (snap.status === "failed") return plan;
  if (!snap.classes.length) throw new SnapshotError("No classes in this snapshot. If the school's site couldn't be read, send status \"failed\" with a note, so nothing is changed.");

  // ---- Classes ----
  const term = slug(snap.term.name);
  const inTerm = known.classes.filter((c) => slug(c.termName) === term);
  const twice = (course: string) => snap.classes.filter((c) => same(c.course, course)).length > 1;
  const seen = new Map<string, SchoolClass>();
  for (const c of snap.classes) {
    const dup = twice(c.course);
    if (dup && !c.period) throw new SnapshotError(`${c.course} is listed twice. Send a period with each one.`);
    const key = `${term}|${c.key ?? `${slug(c.course)}${dup ? `|${slug(c.period!)}` : ""}`}`;
    const free = inTerm.filter((k) => !seen.has(k.id));
    const prev = free.find((k) => k.campusKey === key) ?? free.find((k) => same(k.courseName, c.course) && (!dup || same(k.period, c.period)));
    const row: SchoolClass = {
      id: prev?.id ?? opts.newId(),
      personId,
      campusKey: prev?.campusKey ?? key,
      termName: prev?.termName ?? snap.term.name,
      termStart: snap.term.start ?? prev?.termStart ?? null,
      termEnd: snap.term.end ?? prev?.termEnd ?? null,
      courseName: c.course,
      teacher: c.teacher === undefined ? prev?.teacher ?? null : c.teacher,
      period: c.period === undefined ? prev?.period ?? null : c.period,
      letter: c.letter === undefined ? prev?.letter ?? null : c.letter,
      percent: c.percent === undefined ? prev?.percent ?? null : c.percent,
      lastSyncedAt: at,
      archived: false,
    };
    seen.set(row.id, row);
    plan.classes.push(row);
    if ((c.percent ?? null) !== null || c.letter) plan.history.push({ classId: row.id, onDate: opts.today, percent: row.percent, letter: row.letter });
    if (prev && prev.percent !== null && row.percent !== null && Math.abs(row.percent - prev.percent) >= 3 - 1e-9) changes.gradeMoves.push({ course: row.courseName, from: prev.percent, to: row.percent });
  }
  for (const c of known.classes) {
    if (c.archived || seen.has(c.id)) continue;
    const oldTerm = slug(c.termName) !== term;
    if (oldTerm || (snap.status === "ok" && opts.now.getTime() - Date.parse(c.lastSyncedAt) > DROPPED_MS)) {
      plan.classes.push({ ...c, archived: true });
      changes.archived.push(`${c.courseName} (${c.termName})`);
    } else changes.notRead.push(c.courseName);
  }

  // ---- Assignments ----
  const active = known.work.filter((w) => !w.archived);
  const course = (id: string) => seen.get(id)?.courseName ?? known.classes.find((c) => c.id === id)?.courseName ?? "a class";
  const close = (w: SchoolWork, prev: SchoolWork) => {
    if (prev.status !== "missing" || prev.resolvedAt) return;
    // A zero means it was never turned in, so it clears the list but doesn't earn points.
    const earns = opts.points > 0 && prev.pointsGiven === 0 && w.score !== 0;
    if (earns) {
      w.pointsGiven = opts.points;
      plan.points.push({ delta: opts.points, reason: "Caught up on school work" });
    }
    changes.resolved.push({ name: w.name, course: course(w.classId), points: earns ? opts.points : 0 });
  };
  if (snap.assignments) {
    const openBefore = active.filter((w) => w.status === "missing" && !w.resolvedAt && seen.has(w.classId)).length;
    if (!snap.assignments.length && snap.status === "ok" && openBefore && !snap.confirmedEmpty)
      throw new SnapshotError(`This snapshot has no assignments, but ${openBefore} ${openBefore === 1 ? "was" : "were"} missing last time. If the school really shows none, send it again with confirmed_empty true. If the page didn't load, send status "partial" and leave assignments out.`);
    const used = new Set<string>();
    const claimed = new Set(snap.assignments.map((a) => a.key).filter(Boolean));
    for (const a of snap.assignments) {
      const fits = plan.classes.filter((c) => !c.archived && same(c.courseName, a.course));
      const cls = fits.length > 1 ? fits.find((c) => same(c.period, a.period)) : fits[0];
      if (!cls) throw new SnapshotError(fits.length ? `"${a.name}" is for ${a.course}, which is listed twice. Send its period too.` : `"${a.name}" is for "${a.course}", which isn't in classes. Use the same course name in both lists.`);
      const key = a.key ?? `${cls.campusKey}|${slug(a.name)}|${a.dueOn ?? ""}`;
      // The key first. If an agent labels it differently one day, the same name, class and due date is the same work.
      const prev =
        active.find((w) => w.campusKey === key) ??
        active.find((w) => !used.has(w.id) && !claimed.has(w.campusKey) && w.classId === cls.id && same(w.name, a.name) && w.dueOn === a.dueOn);
      if (prev ? used.has(prev.id) : plan.work.some((w) => w.campusKey === key)) continue; // listed twice in one read
      const open = isOpen(a.status);
      const row: SchoolWork = {
        id: prev?.id ?? opts.newId(),
        personId,
        classId: cls.id,
        campusKey: prev?.campusKey ?? key,
        name: a.name,
        dueOn: a.dueOn,
        status: a.status,
        score: a.score,
        possible: a.possible,
        firstSeenAt: prev?.firstSeenAt ?? at,
        resolvedAt: open ? null : prev ? prev.resolvedAt ?? at : null,
        kidSaysDone: Boolean(prev?.kidSaysDone && !(prev.resolvedAt && open)),
        pointsGiven: prev?.pointsGiven ?? 0,
        archived: false,
      };
      if (prev) used.add(prev.id);
      if (a.status === "missing" && (!prev || prev.status !== "missing" || prev.resolvedAt)) changes.newMissing.push({ name: a.name, course: cls.courseName, dueOn: a.dueOn });
      if (!open && prev) close(row, prev);
      plan.work.push(row);
    }
    // Gone from a full read of a class we did read: it's no longer open.
    if (snap.status === "ok")
      for (const w of active) {
        if (used.has(w.id) || w.resolvedAt || !isOpen(w.status) || !seen.has(w.classId)) continue;
        const row: SchoolWork = { ...w, status: w.status === "missing" ? "turned_in" : w.status, resolvedAt: at };
        close(row, w);
        plan.work.push(row);
      }
  }

  // ---- Attendance ----
  const taken = new Set<string>();
  for (const a of snap.attendance ?? []) {
    const key = a.key ?? `${a.onDate}|${slug(a.period ?? "")}|${slug(a.course ?? "")}`;
    const prev =
      known.attendance.find((x) => x.campusKey === key) ??
      known.attendance.find((x) => !taken.has(x.campusKey) && x.onDate === a.onDate && same(x.period, a.period) && same(x.course, a.course));
    const campusKey = prev?.campusKey ?? key;
    if (taken.has(campusKey)) continue;
    taken.add(campusKey);
    const row: Attendance = { id: prev?.id ?? opts.newId(), personId, campusKey, onDate: a.onDate, period: a.period, course: a.course, kind: a.kind, excused: a.excused, note: a.note };
    plan.attendance.push(row);
    if (!prev) changes.newAttendance.push(row);
  }

  plan.sync.summary ??= changeLine(changes);
  return plan;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One short line for the sync log. */
export function changeLine(c: Changes): string {
  const moves = c.gradeMoves.map((m) => `${m.course} ${m.to > m.from ? "up" : "down"} ${round(Math.abs(m.to - m.from))}`);
  const parts = [
    c.newMissing.length ? `${c.newMissing.length} new missing` : "",
    c.resolved.length ? `${c.resolved.length} cleared` : "",
    ...moves,
    c.newAttendance.length ? plural(c.newAttendance.length, "new attendance mark") : "",
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing new";
}

export const round = (n: number) => Math.round(n * 10) / 10;
