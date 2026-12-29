import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar, Card, InkCard } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { Spark } from "@/components/training/bits";
import { currentParent } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { store } from "@/lib/store";
import { addDaysISO, BODY_LABEL, fmt, fmtDelta, KID_EFFORT, shortDate } from "@/lib/training/engine";
import { athletes } from "@/lib/training/load";
import { PROGRAMS } from "@/lib/training/programs";
import { savePlan, stopPlan } from "@/app/train/actions";

const field = "rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold min-w-0";
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function TrainingProgress() {
  const parent = await currentParent();
  if (!parent) redirect("/parents");
  const [people, all] = await Promise.all([store.people(), athletes()]);
  const kids = people.filter((p) => p.role !== "parent" && p.role !== "kitchen" && p.role !== "guest");
  const flagged = kids.flatMap((k) => {
    const a = all.get(k.id);
    return a ? a.recent.filter((l) => l.body === "pain" && l.onDate >= addDaysISO(todayISO(), -14)).map((l) => ({ k, l })) : [];
  });

  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <header>
        <Link href="/parents/training" className="eyebrow">← Kids&apos; workouts</Link>
        <h1 className="display mt-2 text-[36px]">How it&apos;s going</h1>
        <p className="mt-1 text-sm font-semibold text-muted">This week, records, and which plan each kid is on.</p>
      </header>

      {flagged.length > 0 && (
        <InkCard className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">Check in</p>
          <ul className="mt-1">
            {flagged.map(({ k, l }) => (
              <li key={l.id} className="border-t border-white/10 py-2.5 first:border-0">
                <p className="font-extrabold">{k.displayName} said something hurts after {l.title}</p>
                <p className="text-xs text-[#c5d3ce]">{shortDate(l.onDate)}{l.note ? ` · "${l.note}"` : ""}</p>
              </li>
            ))}
          </ul>
        </InkCard>
      )}

      {kids.map((k) => {
        const a = all.get(k.id);
        const sessionsLeft = a ? a.sessions.length - a.doneThisWeek : 0;
        const efforts = a?.recent.slice(0, 8).filter((l) => l.effort).map((l) => l.effort!) ?? [];
        const avgEffort = efforts.length ? Math.round((efforts.reduce((x, y) => x + y, 0) / efforts.length) * 10) / 10 : null;
        return (
          <Card key={k.id} className="p-4">
            <div className="flex items-center gap-3">
              <Avatar initials={k.initials} size={40} done={!!a && a.sessions.length > 0 && sessionsLeft === 0} />
              <div className="min-w-0 flex-1">
                <p className="text-base font-extrabold">{k.displayName}</p>
                <p className="text-xs text-muted">
                  {a ? `${a.program.title} · ${a.started ? `week ${a.weekNo} of ${a.program.weeks.length}` : `starts ${shortDate(a.plan.startedOn)}`} · ${a.week.phase}` : "No plan"}
                </p>
              </div>
              {a && (
                <Link href={`/train/${k.slug}`} className="grid min-h-11 place-items-center rounded-btn border border-line px-4 text-[14px] font-bold">
                  Open
                </Link>
              )}
            </div>
            {a && (
              <Link href={`/parents/training/${k.slug}`} className="mt-3 grid min-h-12 place-items-center rounded-btn bg-volt px-4 text-[15px] font-extrabold text-onvolt">
                Edit workouts
              </Link>
            )}

            {a && (
              <>
                <div className={`mt-3 grid gap-2 text-center ${a.daily ? "grid-cols-4" : "grid-cols-3"}`}>
                  {a.daily && (
                    <div className="rounded-[10px] bg-soft p-2.5">
                      <p className="display text-[24px]">{a.daily.last7.filter((x) => x.done).length}/7</p>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{a.daily.session.title.replace("Daily ", "")} · {a.daily.streak}d streak</p>
                    </div>
                  )}
                  <div className="rounded-[10px] bg-soft p-2.5">
                    <p className="display text-[24px]">{a.doneThisWeek}/{a.sessions.length}</p>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">This week</p>
                  </div>
                  <div className="rounded-[10px] bg-soft p-2.5">
                    <p className="display text-[24px]">{a.totalDue ? Math.round((a.totalDone / a.totalDue) * 100) : 0}%</p>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Kept up</p>
                  </div>
                  <div className="rounded-[10px] bg-soft p-2.5">
                    <p className={`display ${a.program.effortScale === "rpe" || avgEffort === null ? "text-[24px]" : "text-[16px] leading-[24px]"}`}>
                      {avgEffort === null ? "—" : a.program.effortScale === "rpe" ? avgEffort : KID_EFFORT.reduce((b, e) => (Math.abs(e.v - avgEffort) < Math.abs(b.v - avgEffort) ? e : b)).label}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{a.program.effortScale === "rpe" ? "Avg RPE" : "Usual effort"}</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
                  {a.bests.map((b) => {
                    const delta = b.first !== null && b.best !== null && b.history.length > 1 ? b.best - b.first : null;
                    return (
                      <div key={b.metric.key} className="rounded-[10px] border border-line p-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{b.metric.label}</p>
                        <div className="flex items-end justify-between gap-1">
                          <p className="text-lg font-extrabold">{fmt(b.metric, b.best)}</p>
                          <Spark values={b.history.map((h) => h.value)} lowerIsBetter={b.metric.lowerIsBetter} width={48} height={20} />
                        </div>
                        <p className="text-[11px] font-semibold text-muted">{delta !== null && delta !== 0 ? `${fmtDelta(b.metric, delta)} since first` : b.best === null ? "Not tested" : "First mark"}</p>
                      </div>
                    );
                  })}
                </div>

                {a.recent.length > 0 && (
                  <ul className="mt-3">
                    {a.recent.slice(0, 4).map((l) => (
                      <li key={l.id} className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm">
                        <span>
                          <b>{l.title}</b>{" "}
                          <span className="text-muted">
                            · {[l.effort ? (a.program.effortScale === "rpe" ? `RPE ${l.effort}` : KID_EFFORT.find((e) => e.v === l.effort)?.label) : null, l.body ? BODY_LABEL[l.body] : null, l.minutes ? `${l.minutes} min` : null].filter(Boolean).join(" · ")}
                          </span>
                          {l.note && <span className="block text-xs text-muted">&ldquo;{l.note}&rdquo;</span>}
                        </span>
                        <span className="flex-none text-xs font-semibold text-muted">{shortDate(l.onDate)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            <details className="mt-3 border-t border-line pt-3">
              <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-muted">{a ? "Change plan" : "Pick a plan"}</summary>
              <form action={savePlan} className="mt-3 grid grid-cols-2 gap-2">
                <input type="hidden" name="personId" value={k.id} />
                <select name="programKey" defaultValue={a?.program.key ?? PROGRAMS.find((p) => p.athlete === k.slug)?.key} className={`${field} col-span-2`} aria-label="Program">
                  {PROGRAMS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.title} · {p.sport}
                    </option>
                  ))}
                </select>
                <label className="col-span-2 flex flex-col gap-1 text-xs font-bold text-muted">
                  Week 1 starts (snaps to that Monday)
                  <input type="date" name="startedOn" defaultValue={a?.plan.startedOn ?? todayISO()} className={field} />
                </label>
                <fieldset className="col-span-2">
                  <legend className="text-xs font-bold text-muted">Training days</legend>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {DAYS.map((d, i) => (
                      <label key={d} className="flex items-center gap-1.5 rounded-btn border border-line px-2.5 py-2 text-xs font-bold">
                        <input type="checkbox" name="days" value={i} defaultChecked={a?.plan.days.includes(i)} className="h-4 w-4" /> {d}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <SubmitButton pending="Saving…" className="col-span-2 rounded-btn bg-volt px-4 py-2.5 text-sm font-black text-onvolt">
                  Save plan
                </SubmitButton>
              </form>
              {a && (
                <form action={stopPlan.bind(null, a.plan.id)} className="mt-2">
                  <button className="text-xs font-bold text-muted">Stop this plan</button>
                </form>
              )}
              {a && <p className="mt-2 text-xs text-muted">Same program with a new date keeps the history. A different program starts fresh.</p>}
            </details>

            {a && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-muted">Coach&apos;s notes on this plan</summary>
                <p className="mt-2 text-sm text-muted">{a.program.summary}</p>
                <ul className="mt-2 list-disc pl-5 text-sm text-muted">
                  {a.program.principles.map((p) => (
                    <li key={p} className="mt-1">{p}</li>
                  ))}
                </ul>
              </details>
            )}
          </Card>
        );
      })}
    </main>
  );
}
