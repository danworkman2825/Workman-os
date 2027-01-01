import "server-only";
import { revalidatePath } from "next/cache";
import { addDays } from "@/lib/calendar/time";
import { todayISO } from "@/lib/dates";
import { dueSoon, gradeText, missingWork, runSync, school, termAttendance, whenRead } from "@/lib/school";
import { round, SnapshotError, type Snapshot } from "@/lib/school-sync";
import { WORK_STATUSES, type Attendance, type Person, type SchoolClass, type SchoolWork, type WorkStatus } from "@/lib/types";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/**
 * School, filled by the parents' agent: it reads the school's site once a day and sends a snapshot.
 * Parents only. Kids see their own grades on the School tab.
 */
type In = Record<string, unknown>;
const personProp = { person_id: { type: "string", description: "The kid: first name or id" } };

function kid(ctx: ToolContext, input: In): Person {
  const ref = read.str(input, "person_id", 80);
  if (!ref) throw new ToolInputError("Which kid? Send person_id, a first name or id.");
  const p = findPerson(ctx.people, ref);
  if (!p || p.role === "parent" || p.role === "kitchen") throw new ToolInputError(`No kid named "${ref}".`);
  return p;
}

// ---------- Reading the snapshot ----------
const MAX = { classes: 30, assignments: 600, attendance: 600 };
function rows(v: unknown, key: keyof typeof MAX): In[] {
  if (!Array.isArray(v)) throw new ToolInputError(`${key} must be a list.`);
  if (v.length > MAX[key]) throw new ToolInputError(`Too many ${key}: ${v.length}. The most in one call is ${MAX[key]}.`);
  return v.map((r, i) => {
    if (!r || typeof r !== "object" || Array.isArray(r)) throw new ToolInputError(`${key} ${i + 1} isn't an object.`);
    return r as In;
  });
}
function date(r: In, key: string, where: string): string | null {
  const v = r[key];
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).slice(0, 10);
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;
  if (!ok) throw new ToolInputError(`${where}: ${key} must be a date like 2027-01-08.`);
  return s;
}
/** Text that may come as a number (period 3). */
const text = (r: In, key: string, max = 200) => read.str(typeof r[key] === "number" ? { [key]: String(r[key]) } : r, key, max);
/** Left out stays undefined, so a partial read doesn't wipe what we have. */
const given = <T,>(r: In, key: string, v: T) => (r[key] === undefined ? undefined : v);
function number(r: In, key: string, where: string, max: number): number | null {
  const v = r[key];
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v.replace(/%$/, "").trim()) : Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new ToolInputError(`${where}: ${key} isn't a number this can use.`);
  return Math.round(n * 100) / 100;
}
function status(v: unknown): WorkStatus | null {
  const s = String(v ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return WORK_STATUSES.find((x) => x === s) ?? null;
}
function excused(v: unknown): Attendance["excused"] {
  const s = String(v ?? "unknown").trim().toLowerCase();
  return s === "true" ? "true" : s === "false" ? "false" : "unknown";
}

function snapshot(input: In): Snapshot {
  const st = input.status === undefined ? "ok" : String(input.status);
  if (st !== "ok" && st !== "partial" && st !== "failed") throw new ToolInputError("status is ok, partial or failed.");
  const note = read.str(input, "note", 500);
  const base = { status: st, summary: read.str(input, "summary", 500), note, confirmedEmpty: read.bool(input, "confirmed_empty") ?? false } as const;
  if (st === "failed") return { ...base, term: { name: "", start: null, end: null }, classes: [] };

  const t = (typeof input.term === "string" ? { name: input.term } : input.term) as In | undefined;
  const termName = t && typeof t === "object" ? text(t, "name", 60) : null;
  if (!termName) throw new ToolInputError("Send the term with its name, like { name: \"Term 2\", start: \"2026-10-28\", end: \"2027-01-15\" }.");
  return {
    ...base,
    term: { name: termName, start: date(t!, "start", "term"), end: date(t!, "end", "term") },
    classes: rows(input.classes ?? [], "classes").map((r, i) => {
      const course = text(r, "course", 120);
      if (!course) throw new ToolInputError(`Class ${i + 1} needs a course name.`);
      return { key: text(r, "campus_key"), course, teacher: given(r, "teacher", text(r, "teacher", 120)), period: given(r, "period", text(r, "period", 20)), letter: given(r, "letter", text(r, "letter", 10)), percent: given(r, "percent", number(r, "percent", course, 1000)) };
    }),
    assignments: input.assignments === undefined || input.assignments === null ? undefined : rows(input.assignments, "assignments").map((r, i) => {
      const name = text(r, "name");
      const course = text(r, "class", 120);
      if (!name || !course) throw new ToolInputError(`Assignment ${i + 1} needs a name and its class.`);
      const s = status(r.status);
      if (!s) throw new ToolInputError(`"${name}": status is ${WORK_STATUSES.join(", ")}.`);
      return { key: text(r, "campus_key"), course, period: text(r, "period", 20), name, dueOn: date(r, "due_date", `"${name}"`), status: s, score: number(r, "score", `"${name}"`, 99999), possible: number(r, "points_possible", `"${name}"`, 99999) };
    }),
    attendance: input.attendance === undefined || input.attendance === null ? undefined : rows(input.attendance, "attendance").map((r, i) => {
      const onDate = date(r, "date", `Attendance ${i + 1}`);
      if (!onDate) throw new ToolInputError(`Attendance ${i + 1} needs a date.`);
      if (r.kind !== "absent" && r.kind !== "tardy") throw new ToolInputError(`Attendance on ${onDate}: kind is absent or tardy.`);
      return { key: text(r, "campus_key"), onDate, period: text(r, "period", 20), course: text(r, "course", 120), kind: r.kind, excused: excused(r.excused), note: text(r, "note", 300) };
    }),
  };
}

const sync: AgentTool = {
  name: "school_sync_snapshot",
  status: "Saving today's school update",
  pillar: "mind",
  description:
    "Save one day's read of a kid's school site, all in one call: the term, every class with its grade, every assignment that's missing or coming up (plus recently turned in, late or graded ones), and this term's attendance. Running it again updates the same rows, never duplicates. " +
    "With status ok, missing or upcoming work that isn't in assignments is marked as no longer open, so only send ok when the whole list loaded. Use partial when some of it didn't load (leave out what you couldn't read, nothing gets cleared) and failed when none of it did. A new term name puts the old term's classes away. " +
    "Returns what changed: new missing work, work that cleared, grades that moved 3 points or more, and new absences or tardies.",
  input_schema: {
    type: "object",
    properties: {
      ...personProp,
      term: { type: "object", description: "Spell the name the same way every day", properties: { name: { type: "string" }, start: { type: "string", description: "YYYY-MM-DD" }, end: { type: "string", description: "YYYY-MM-DD" } }, required: ["name"] },
      classes: {
        type: "array",
        description: "Every class this term",
        items: { type: "object", properties: { course: { type: "string" }, teacher: { type: "string" }, period: { type: "string" }, letter: { type: ["string", "null"], description: "Letter grade" }, percent: { type: ["number", "null"] }, campus_key: { type: "string", description: "The school site's id for the class, if it shows one" } }, required: ["course"] },
      },
      assignments: {
        type: "array",
        items: {
          type: "object",
          properties: {
            class: { type: "string", description: "The course name exactly as in classes" },
            period: { type: "string", description: "Only needed when two classes share a name" },
            name: { type: "string" },
            due_date: { type: "string", description: "YYYY-MM-DD" },
            status: { type: "string", enum: [...WORK_STATUSES], description: "late = handed in late" },
            score: { type: ["number", "null"] },
            points_possible: { type: ["number", "null"] },
            campus_key: { type: "string", description: "The school site's id for it. Leave out if there isn't one; don't make one up." },
          },
          required: ["class", "name", "status"],
        },
      },
      attendance: {
        type: "array",
        items: { type: "object", properties: { date: { type: "string", description: "YYYY-MM-DD" }, period: { type: "string" }, course: { type: "string" }, kind: { type: "string", enum: ["absent", "tardy"] }, excused: { type: ["string", "boolean"], description: "true, false or unknown" }, note: { type: "string" }, campus_key: { type: "string" } }, required: ["date", "kind"] },
      },
      summary: { type: "string", description: "One or two plain sentences for the parents' log" },
      status: { type: "string", enum: ["ok", "partial", "failed"], description: "Default ok" },
      note: { type: "string", description: "What went wrong, for partial or failed" },
      confirmed_empty: { type: "boolean", description: "Only when the site really lists no assignments at all and some were missing before" },
    },
    required: ["person_id"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = kid(ctx, input);
    const snap = snapshot(input);
    let plan;
    try {
      plan = await runSync(p.id, snap);
    } catch (e) {
      if (e instanceof SnapshotError) throw new ToolInputError(`Nothing was saved. ${e.message}`);
      throw e;
    }
    revalidatePath("/", "layout");
    const logInput = { person_id: p.slug, status: snap.status };
    if (snap.status === "failed") return { content: `Logged a failed read for ${p.displayName}. Nothing else changed.`, summary: `School read failed for ${p.displayName}`, logInput };
    const c = plan.changes;
    const list = (head: string, lines: string[]) => (lines.length ? [`${head}:`, ...lines.map((l) => `- ${l}`)] : []);
    const out = [
      `Saved ${p.displayName}'s school update${snap.status === "partial" ? " (partial, nothing was cleared for being absent)" : ""}: ${plan.classes.filter((x) => !x.archived).length} classes, ${snap.assignments?.length ?? 0} assignments, ${plan.attendance.length} attendance marks.`,
      ...list("New missing", c.newMissing.map((m) => `${m.name} (${m.course}${m.dueOn ? `, due ${m.dueOn}` : ""})`)),
      ...list("Cleared", c.resolved.map((m) => `${m.name} (${m.course})${m.points ? `, +${m.points} points` : ""}`)),
      ...list("Grades that moved 3+ points", c.gradeMoves.map((m) => `${m.course}: ${round(m.from)}% to ${round(m.to)}%`)),
      ...list("New attendance", c.newAttendance.map(mark)),
      ...list("Put away", c.archived),
      ...list("Classes we have that weren't in this read (kept as they were)", c.notRead),
    ];
    if (out.length === 1) out.push("Nothing new since last time.");
    return { content: out.join("\n"), summary: `School update for ${p.displayName}`, logInput };
  },
};

const mark = (a: Attendance) => `${a.onDate}: ${a.kind}${a.course ? `, ${a.course}` : ""}${a.period ? `, period ${a.period}` : ""}, ${a.excused === "true" ? "excused" : a.excused === "false" ? "unexcused" : "not marked excused or unexcused"}${a.note ? ` (${a.note})` : ""}`;
const workLine = (w: SchoolWork, classes: SchoolClass[]) =>
  `- ${w.name} (${classes.find((c) => c.id === w.classId)?.courseName ?? "class"}${w.dueOn ? `, due ${w.dueOn}` : ""}): ${w.status.replace("_", " ")}${w.score !== null ? `, ${w.score}${w.possible !== null ? ` of ${w.possible}` : ""}` : ""}${w.kidSaysDone && !w.resolvedAt ? ", kid says it's turned in" : ""}${w.resolvedAt ? `, cleared ${todayISO(new Date(w.resolvedAt))}` : ""} [id ${w.id}]`;

const summary: AgentTool = {
  name: "school_get_summary",
  status: "Checking school",
  pillar: "mind",
  description: "How a kid is doing in school right now: current grades, open missing work, what's due in the next 7 days, this term's absences and tardies, and when the app last got an update.",
  input_schema: { type: "object", properties: personProp, required: ["person_id"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = kid(ctx, input);
    const [classes, work, att, syncs] = await Promise.all([school.classes(p.id), school.work(p.id, true), school.attendance(p.id), school.syncs(p.id, 1)]);
    const last = syncs[0];
    const when = last ? `Last update: ${whenRead(last.syncedAt)} (${last.status}${last.note ? `: ${last.note}` : ""}).` : "No updates yet.";
    if (!classes.length) return { content: `${p.displayName} has no classes in the app. ${when}` };
    const miss = missingWork(work);
    const due = dueSoon(work);
    const term = termAttendance(att, classes);
    const n = (f: (a: Attendance) => boolean) => term.filter(f).length;
    return {
      content: [
        `${p.displayName}, ${classes[0].termName}. ${when}`,
        "Grades:",
        ...classes.map((c) => `- ${c.courseName}${c.period ? ` (period ${c.period})` : ""}: ${gradeText(c)}${c.teacher ? `, ${c.teacher}` : ""}`),
        miss.length ? `Missing (${miss.length}):` : "Nothing missing.",
        ...miss.map((w) => workLine(w, classes)),
        due.length ? "Due in the next 7 days:" : "Nothing due in the next 7 days.",
        ...due.map((w) => workLine(w, classes)),
        `Attendance this term: ${n((a) => a.kind === "absent")} absent (${n((a) => a.kind === "absent" && a.excused === "false")} unexcused), ${n((a) => a.kind === "tardy")} tardy.`,
      ].join("\n"),
    };
  },
};

const listWork: AgentTool = {
  name: "school_list_assignments",
  status: "Checking assignments",
  pillar: "mind",
  description: "A kid's assignments this term, newest due date first. Filter by status (missing means still missing) or by class.",
  input_schema: { type: "object", properties: { ...personProp, status: { type: "string", enum: [...WORK_STATUSES] }, class: { type: "string", description: "Course name, or part of it" } }, required: ["person_id"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = kid(ctx, input);
    const want = input.status === undefined ? null : status(input.status);
    if (input.status !== undefined && !want) throw new ToolInputError(`status is ${WORK_STATUSES.join(", ")}.`);
    const cls = read.str(input, "class", 120)?.toLowerCase();
    const classes = await school.classes(p.id);
    const fits = classes.filter((c) => !cls || c.courseName.toLowerCase().includes(cls));
    if (cls && !fits.length) throw new ToolInputError(`No class like "${cls}". Classes: ${classes.map((c) => c.courseName).join(", ") || "none yet"}.`);
    const ids = new Set(fits.map((c) => c.id));
    const list = (await school.work(p.id)).filter((w) => ids.has(w.classId) && (!want || w.status === want)).sort((a, b) => (b.dueOn ?? "").localeCompare(a.dueOn ?? ""));
    const shown = list.slice(0, 200);
    return { content: list.length ? [...shown.map((w) => workLine(w, classes)), list.length > shown.length ? `${list.length - shown.length} older ones not shown. Filter by class or status.` : ""].filter(Boolean).join("\n") : "No assignments match." };
  },
};

const listAttendance: AgentTool = {
  name: "school_list_attendance",
  status: "Checking attendance",
  pillar: "mind",
  description: "A kid's absences and tardies, newest first, with whether each was excused. From and to are optional dates. Without them it covers the last 120 days.",
  input_schema: { type: "object", properties: { ...personProp, from: { type: "string", description: "YYYY-MM-DD" }, to: { type: "string", description: "YYYY-MM-DD" } }, required: ["person_id"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = kid(ctx, input);
    const to = date(input, "to", "Dates") ?? todayISO();
    const from = date(input, "from", "Dates") ?? addDays(to, -120);
    const list = (await school.attendance(p.id)).filter((a) => a.onDate >= from && a.onDate <= to);
    return { content: list.length ? list.map((a) => `- ${mark(a)}`).join("\n") : `No absences or tardies from ${from} to ${to}.` };
  },
};

export const schoolTools: AgentTool[] = [sync, summary, listWork, listAttendance];
