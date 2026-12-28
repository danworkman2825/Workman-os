import Link from "next/link";
import { isOnceAWeek } from "@/lib/jobs";
import type { Athlete } from "@/lib/training/engine";
import type { DayItem } from "@/lib/types";

/** Today's fitness in one line, with the way to the page where it gets checked off. */
export function FitnessLine({ fit, slug }: { fit: DayItem[]; slug: string }) {
  const today = fit.filter((i) => !isOnceAWeek(i));
  if (!today.length) return null;
  const open = today.filter((i) => !i.done);
  return (
    <Link href={`/train/${slug}`} className="mt-3 flex min-h-11 items-center gap-3 border-t border-line pt-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold">{open.length ? `Today: ${today.length - open.length} of ${today.length} done` : "Today's training is done"}</span>
        {open.length > 0 && <span className="block text-[13px] text-muted">Still to do: {open.map((i) => i.title).join(", ")}</span>}
      </span>
      {open.length > 0 && <span className="flex-none rounded-btn border border-ring px-3 py-2 text-xs font-bold">Open</span>}
    </Link>
  );
}

/** The training card on a kid's own screen. */
export function TrainingCard({ a, slug, fit = [] }: { a: Athlete; slug: string; fit?: DayItem[] }) {
  const { next } = a;
  const all = a.doneThisWeek === a.sessions.length;
  const today = a.doneToday[0];
  return (
    <section className="rounded-card border border-line bg-card p-4">
      <div className="flex items-baseline justify-between">
        <span className="eyebrow">Training{a.level ? ` · ${a.level}` : ""}</span>
        <Link href={`/train/${slug}`} className="text-xs font-bold text-muted">
          {a.started ? `Week ${a.weekNo}` : "Starts soon"} →
        </Link>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {today ? (
            <>
              <p className="display text-[24px]">{today.title} done</p>
              <p className="text-[13px] text-muted">{all ? "Whole week done. Nice." : `${a.doneThisWeek} of ${a.sessions.length} this week.`}</p>
            </>
          ) : next ? (
            <>
              <p className="display text-[24px]">{next.title}</p>
              <p className="text-[13px] text-muted">
                {next.minutes} min · {a.todayIsDay ? "Training day" : `Planned ${next.day}`} · {a.doneThisWeek} of {a.sessions.length} this week
              </p>
            </>
          ) : (
            <>
              <p className="display text-[24px]">Week done</p>
              <p className="text-[13px] text-muted">{a.weekStreak > 1 ? `${a.weekStreak} full weeks in a row.` : "Rest up for next week."}</p>
            </>
          )}
        </div>
        {next && !today && (
          <Link href={`/train/${slug}/${next.key}`} className="flex-none rounded-btn bg-inv px-4 py-3 text-xs font-black text-oninv">
            Start
          </Link>
        )}
      </div>
      <div className="mt-3 flex gap-1" aria-hidden>
        {a.sessions.map((s) => (
          <i key={s.key} className={`h-[5px] flex-1 rounded-[3px] ${s.done ? "bg-ink" : "bg-ring"}`} />
        ))}
      </div>
      <FitnessLine fit={fit} slug={slug} />
      {a.daily && (
        <Link href={`/train/${slug}/${a.daily.session.key}`} className="mt-3 flex items-center gap-3 border-t border-line pt-3">
          <span className={`grid h-7 w-7 flex-none place-items-center rounded-full border-2 ${a.daily.session.done ? "border-ink bg-ink text-oninv" : "border-ink"}`} aria-hidden>
            {a.daily.session.done && (
              <svg width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            )}
          </span>
          <span className="min-w-0 flex-1 text-sm font-extrabold">
            {a.daily.session.title}
            <span className="font-semibold text-muted"> · {a.daily.streak > 0 ? `${a.daily.streak}-day streak` : `${a.daily.session.minutes} min`}</span>
          </span>
          {!a.daily.session.done && <span className="rounded-[6px] bg-volt px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-onvolt">Today</span>}
        </Link>
      )}
    </section>
  );
}

/** Compact "who trains today" list for the kitchen board. */
export function KitchenTraining({ rows }: { rows: { slug: string; name: string; initials: string; a: Athlete }[] }) {
  if (!rows.length) return null;
  return (
    <section className="rounded-card border border-line bg-card px-[18px] py-4">
      <h2 className="display text-[22px]">Training today</h2>
      <ul className="mt-1.5">
        {rows.map(({ slug, name, a }, i) => {
          const today = a.doneToday.length > 0;
          const label = today ? `${a.doneToday[0].title} done` : a.next ? (a.todayIsDay ? a.next.title : "Rest day") : "Week done";
          return (
            <li key={slug} className={i ? "border-t border-line" : ""}>
              <Link href={`/me/${slug}`} className="flex min-h-[44px] items-center gap-3 py-2">
              <span className="w-14 flex-none text-sm font-extrabold">{name}</span>
              <span className={`min-w-0 flex-1 truncate text-[13px] ${today || !a.next ? "text-muted" : "font-bold"}`}>{label}</span>
              <span className="flex-none text-xs font-bold text-muted">
                {a.doneThisWeek}/{a.sessions.length}
              </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The every-day routine: today's status, a 7-day strip and the streak. */
export function DailyCard({ a, slug, compact = false }: { a: Athlete; slug: string; compact?: boolean }) {
  const d = a.daily;
  if (!d) return null;
  const done = !!d.session.done;
  const days = ["S", "M", "T", "W", "T", "F", "S"];
  return (
    <section className={`rounded-card border ${done ? "border-line bg-card" : "border-ink bg-card"} p-4`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <span className="eyebrow">{d.session.title} · every day</span>
          <p className={`display mt-1 ${compact ? "text-[22px]" : "text-[26px]"}`}>
            {done ? "Done today" : d.streak > 0 ? `${d.streak}-day streak` : "Start a streak"}
          </p>
          <p className="text-[13px] text-muted">
            {done ? (d.streak > 1 ? `${d.streak} days in a row. Same time tomorrow.` : "Nice. Come back tomorrow.") : `${d.session.minutes} min · ${d.streak > 0 ? "keep it alive today" : d.session.focus}`}
          </p>
        </div>
        <Link
          href={`/train/${slug}/${d.session.key}`}
          className={`flex-none rounded-btn px-4 py-3 text-xs font-black ${done ? "border border-line" : "bg-volt text-onvolt"}`}
        >
          {done ? "View" : "Go"}
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1" aria-label="Last 7 days">
        {d.last7.map((x) => (
          <div key={x.date} className="flex flex-col items-center gap-1">
            <i className={`h-[6px] w-full rounded-[3px] ${x.done ? "bg-ink" : "bg-ring"}`} />
            <span className="text-[10px] font-bold text-muted">{days[new Date(`${x.date}T12:00:00Z`).getUTCDay()]}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
