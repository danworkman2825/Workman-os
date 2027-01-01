import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { setSchoolPoints } from "@/app/school-actions";
import { SubmitButton } from "@/components/submit-button";
import { Spark } from "@/components/training/bits";
import { Card, Puck, SectionHead, TONE } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { dayLabel, dueSoon, missingWork, school, shortDate, termAttendance, weekMove, whenRead } from "@/lib/school";
import { store } from "@/lib/store";
import type { Attendance, GradePoint, SchoolClass, SchoolWork } from "@/lib/types";
import { TurnedIn } from "./turned-in";

/**
 * A kid's School tab: what to turn in, then grades. A parent opening the same page also gets trends,
 * attendance and the update log. Kids never see attendance here, and the database doesn't send it to them.
 */
export default async function School({ params }: PageProps<"/school/[slug]">) {
  const { slug } = await params;
  const [people, viewer] = await Promise.all([store.people(), store.me()]);
  const kid = people.find((p) => p.slug === slug && p.role !== "parent" && p.role !== "kitchen");
  if (!kid) notFound();
  if (!(await canActFor(kid.id))) redirect(`/who/${slug}`);
  const parent = viewer?.role === "parent";

  const [classes, work, history, attendance, syncs, points] = await Promise.all([
    school.classes(kid.id),
    school.work(kid.id, true),
    school.history(kid.id),
    parent ? school.attendance(kid.id) : [],
    parent ? school.syncs(kid.id, 10) : [],
    parent ? school.points() : 0,
  ]);
  const today = todayISO();
  const missing = missingWork(work);
  const due = dueSoon(work, today);
  const updated = classes.map((c) => c.lastSyncedAt).sort().at(-1);
  const course = (w: SchoolWork) => classes.find((c) => c.id === w.classId)?.courseName ?? "Class";

  const toDo = (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionHead title="To do" right={missing.length + due.length > 0 && <span className="text-[15px] text-muted">{missing.length + due.length} {missing.length + due.length === 1 ? "thing" : "things"}</span>} />
      {missing.length + due.length === 0 && (
        <Card className="flex items-center gap-3.5 p-4">
          <Puck icon={GraduationCap} tone={TONE.green} />
          <div>
            <p className="text-[16px] font-bold">All caught up</p>
            <p className="text-[14px] text-muted">Nothing to turn in and nothing due this week. Nice work.</p>
          </div>
        </Card>
      )}
      {missing.length > 0 && <WorkCard title="Catch up" rows={missing.map((w) => ({ w, sub: `${course(w)}${w.dueOn ? ` · was due ${shortDate(w.dueOn)}` : ""}` }))} />}
      {due.length > 0 && <WorkCard title="Due this week" rows={due.map((w) => ({ w, sub: `${course(w)} · ${w.dueOn === today ? "today" : w.dueOn! < today ? `was due ${shortDate(w.dueOn!)}` : dayLabel(w.dueOn!, true)}` }))} />}
    </div>
  );
  const grades = (
    <div className="flex min-w-0 flex-col gap-4">
      <SectionHead title="Grades" right={<span className="min-w-0 truncate text-[15px] text-muted">{classes[0]?.termName}</span>} />
      <ul className="grid grid-cols-2 gap-2.5">
        {classes.map((c) => <GradeCard key={c.id} c={c} move={weekMove(c, history, today)} />)}
      </ul>
    </div>
  );

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-4 pb-10 pt-[max(20px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <header>
        <Link href={parent ? "/parents" : `/me/${slug}`} className="inline-flex min-h-8 items-center text-[14px] font-bold text-muted">← {parent ? "Parents" : "My day"}</Link>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <h1 className="display text-[34px]">{parent ? `${kid.displayName}’s school` : "School"}</h1>
          {updated && <p className="flex-none text-right text-[13px] text-muted">Updated {whenRead(updated)}</p>}
        </div>
      </header>

      {classes.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 px-6 py-10 text-center">
          <Puck icon={GraduationCap} tone={TONE.teal} size={52} />
          <h2 className="display mt-1 text-[20px]">Nothing here yet</h2>
          <p className="max-w-[36ch] text-[14px] text-muted">
            {parent ? "Classes and grades show up after the first school update." : viewer ? "Your classes and what's due show up after the first school update." : "Grades are private. They show on a kid's own phone and on Mom and Dad's."}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
          {toDo}
          {grades}
          {parent && <Trends classes={classes} history={history} />}
          {parent && <AttendanceCard rows={termAttendance(attendance, classes)} />}
        </div>
      )}

      {parent && (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5">
          <Card className="p-4">
            <h2 className="eyebrow">Update log</h2>
            {syncs.length === 0 && <p className="mt-2 text-[14px] text-muted">No updates yet.</p>}
            <ul className="mt-1">
              {syncs.map((s) => (
                <li key={s.id} className="border-t border-line py-2.5 first:border-0">
                  <p className="flex items-baseline justify-between gap-3 text-[15px] font-bold">
                    <span className="first-letter:uppercase">{whenRead(s.syncedAt)}</span>
                    {s.status !== "ok" && <span className="flex-none rounded-full bg-soft px-2.5 py-0.5 text-[12px]">{s.status === "partial" ? "Part of it" : "Didn't load"}</span>}
                  </p>
                  {(s.summary || s.note) && <p className="break-words text-[14px] text-muted">{[s.summary, s.note].filter(Boolean).join(" · ")}</p>}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-4">
            <h2 className="eyebrow">Points for catching up</h2>
            <p className="mt-1 text-[14px] text-muted">Give points when missing work is confirmed turned in. They count toward goals, like job points. Off unless you turn it on, for every kid.</p>
            <form action={setSchoolPoints} className="mt-3 flex gap-2">
              <select name="points" defaultValue={points} key={points} aria-label="Points for each one" className="min-h-11 min-w-0 flex-1 rounded-btn border border-line bg-canvas px-3 text-[15px] font-semibold">
                {[...new Set([0, 1, 2, 3, 5, 10, 15, 20, points])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n === 0 ? "Off" : `${n} ${n === 1 ? "point" : "points"} each`}</option>)}
              </select>
              <SubmitButton pending="Saving" className="min-h-11 rounded-btn bg-inv px-4 text-[14px] font-bold text-oninv">Save</SubmitButton>
            </form>
          </Card>
        </div>
      )}
    </main>
  );
}

function WorkCard({ title, rows }: { title: string; rows: { w: SchoolWork; sub: string }[] }) {
  return (
    <Card className="px-4 pb-1.5 pt-3.5">
      <h3 className="eyebrow">{title} · {rows.length}</h3>
      <ul className="mt-1">
        {rows.map(({ w, sub }) => (
          <li key={w.id} className="flex items-center gap-3 border-t border-line py-3 first:border-0">
            <div className="min-w-0 flex-1">
              <p className="break-words text-[16px] font-bold leading-snug">{w.name}</p>
              <p className="text-[14px] text-muted">{sub}</p>
            </div>
            <TurnedIn id={w.id} done={w.kidSaysDone} name={w.name} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

const pct = (n: number | null) => (n === null ? "" : `${Math.round(n)}%`);

function GradeCard({ c, move }: { c: SchoolClass; move: number | null }) {
  const up = move !== null && move >= 0.5;
  const down = move !== null && move <= -0.5;
  return (
    <li className="min-w-0 rounded-card border border-line bg-card p-3.5">
      <p className="truncate text-[14px] font-bold text-muted">{c.courseName}</p>
      <div className="mt-1.5 flex items-baseline justify-between gap-2">
        <span className="display text-[27px]">{c.letter ?? (c.percent === null ? "–" : pct(c.percent))}</span>
        <span className="flex items-baseline gap-1 text-[15px] font-bold">
          {c.letter ? pct(c.percent) : c.percent === null ? <span className="text-[13px] font-medium text-muted">No grade yet</span> : ""}
          {(up || down) && <span role="img" aria-label={up ? "up from last week" : "down from last week"} className={`text-[12px] ${up ? "text-[#1f9e6e]" : "text-[#c07f0c]"}`}>{up ? "▲" : "▼"}</span>}
        </span>
      </div>
    </li>
  );
}

function Trends({ classes, history }: { classes: SchoolClass[]; history: GradePoint[] }) {
  const rows = classes.map((c) => ({ c, pts: history.filter((h) => h.classId === c.id && h.percent !== null) }));
  return (
    <Card className="p-4">
      <h2 className="eyebrow">Grade trends</h2>
      <ul className="mt-1">
        {rows.map(({ c, pts }) => (
          <li key={c.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold">{c.courseName}</p>
              <p className="truncate text-[14px] text-muted">{pts.length > 1 ? `${pct(pts[0].percent)} on ${shortDate(pts[0].onDate)}, now ${pct(pts.at(-1)!.percent)}` : "Starts after a second update"}</p>
            </div>
            <Spark values={pts.map((p) => p.percent!)} dot="latest" />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function AttendanceCard({ rows }: { rows: Attendance[] }) {
  const courses = [...new Set(rows.map((a) => a.course ?? "All day"))].map((name) => {
    const mine = rows.filter((a) => (a.course ?? "All day") === name);
    return { name, mine, absent: mine.filter((a) => a.kind === "absent").length, tardy: mine.filter((a) => a.kind === "tardy").length, un: mine.filter((a) => a.excused === "false").length };
  }).sort((a, b) => b.un - a.un || b.mine.length - a.mine.length);
  return (
    <Card className="p-4">
      <h2 className="eyebrow">Attendance this term</h2>
      {courses.length === 0 && <p className="mt-2 text-[14px] text-muted">No absences or tardies.</p>}
      <ul className="mt-1">
        {courses.map(({ name, mine, absent, tardy, un }) => (
          <li key={name} className="border-t border-line first:border-0">
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{name}</span>
                  <span className="block text-[14px] text-muted">{[absent && `${absent} ${absent === 1 ? "absence" : "absences"}`, tardy && `${tardy} ${tardy === 1 ? "tardy" : "tardies"}`].filter(Boolean).join(" · ")}</span>
                </span>
                {un > 0 && <span className="flex-none rounded-full bg-[color-mix(in_srgb,#e0664f_16%,var(--wos-card))] px-2.5 py-1 text-[12px] font-bold text-[color-mix(in_srgb,#e0664f_62%,var(--wos-ink))]">{un} unexcused</span>}
                <span className="text-muted transition group-open:rotate-90" aria-hidden>›</span>
              </summary>
              <ul className="pb-3 text-[14px]">
                {mine.map((a) => (
                  <li key={a.id} className={a.excused === "false" ? "font-bold" : "text-muted"}>
                    {dayLabel(a.onDate)}: {a.kind}, {a.excused === "true" ? "excused" : a.excused === "false" ? "unexcused" : "not marked yet"}{a.note ? ` · ${a.note}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </Card>
  );
}
