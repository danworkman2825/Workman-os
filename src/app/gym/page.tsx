import Link from "next/link";
import { Avatar, Card, InkCard } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { gym } from "@/lib/gym/data";
import { DIVISION_LABEL, exercise } from "@/lib/gym/library";
import { dayPlan, mondayOf, PHASE_LABEL, PHASE_NOTE, weekInfo, weekPlan } from "@/lib/gym/program";
import { fmtTime, itemsFor, targetText } from "@/lib/gym/progress";
import { gymPeople, sexHint } from "@/lib/gym/who";
import { isDemo } from "@/lib/store";
import { startOwn, startPlanned } from "./actions";
import { Chip, GymHeader, NoGym } from "./gym-ui";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function GymToday() {
  const { me, partner } = await gymPeople();
  if (!me) return <NoGym />;

  const today = todayISO();
  const mon = mondayOf(today);
  const [profile, history, sessions] = await Promise.all([
    gym.profile(me.id, sexHint(me)),
    gym.history(me.id),
    gym.sessions([me.id, ...(partner ? [partner.id] : [])], mon),
  ]);
  const info = weekInfo(profile, today);
  const plan = dayPlan(profile, today);
  const items = itemsFor(plan, profile, history);
  const week = weekPlan(profile, today);
  const mineToday = sessions.filter((s) => s.personId === me.id && s.onDate === today);
  const active = sessions.find((s) => s.personId === me.id && s.status === "active");
  const doneToday = mineToday.find((s) => s.status === "done" && s.planKey === plan.key);
  const partnerToday = partner ? sessions.filter((s) => s.personId === partner.id && s.onDate === today) : [];
  const recentPrs = history.filter((r) => r.isPr).slice(0, 4);
  const blocks = [...new Set(items.map((i) => i.block))];
  const weekDone = (pid: string, date: string) => sessions.some((s) => s.personId === pid && s.onDate === date && s.status === "done");
  const doneCount = week.filter((d) => weekDone(me.id, d.date)).length;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-14 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <GymHeader active="today" initials={me.initials} name={me.displayName} demo={isDemo} partnerSlug={partner?.slug} />

      <div className="flex flex-wrap items-center gap-2">
        <Chip volt>Week {info.week} · {PHASE_LABEL[info.phase]}{info.deload ? " · Deload" : ""}</Chip>
        {profile.raceOn && info.weeksToRace !== null ? (
          <Chip>{info.raceWeek ? "Race week" : `${info.weeksToRace} wk to ${profile.raceName ?? "Hyrox"}`}</Chip>
        ) : (
          <Link href="/gym/plan"><Chip>Set a race date →</Chip></Link>
        )}
        <Chip>{DIVISION_LABEL[profile.division]}</Chip>
      </div>

      {active && active.planKey !== plan.key && (
        <Link href={`/gym/s/${active.id}`} className="flex items-center justify-between rounded-card border-2 border-ink bg-card p-4">
          <span className="font-extrabold">{active.title} is still open</span>
          <span className="text-xs font-black ">Resume →</span>
        </Link>
      )}

      {/* iPhone: one column. iPad: today's session on the left, partner and the week beside it. */}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-5">
        {/* Today's session */}
        <InkCard className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">
                Today · {plan.focus}{plan.partner && partner ? ` · with ${partner.displayName}` : ""}
              </p>
              <p className="display mt-1.5 text-[34px]">{plan.title}</p>
              <p className="mt-1 text-[13px] text-[#c5d3ce]">About {plan.minutes} min · Vitality</p>
            </div>
            {doneToday && <span className="rounded-full bg-volt px-3 py-1 text-xs font-extrabold text-onvolt">Done</span>}
          </div>
          <ol className="mt-4 flex flex-col gap-3">
            {blocks.map((b) => (
              <li key={b}>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9a9ca1]">{b}</p>
                <ul className="mt-1">
                  {items.filter((i) => i.block === b).map((i, n) => (
                    <li key={n} className="flex items-baseline justify-between gap-3 border-b border-white/10 py-1.5 last:border-0">
                      <span className="text-[15px] font-bold">{exercise(i.key).name}</span>
                      <span className="text-right text-[13px] font-semibold text-[#c5d3ce]">{targetText(i)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          {doneToday ? (
            <Link href={`/gym/s/${doneToday.id}`} className="mt-5 block rounded-btn border border-white/25 px-4 py-3.5 text-center text-sm font-black ">See the session</Link>
          ) : (
            <form action={startPlanned.bind(null, undefined)} className="mt-5">
              <button className="w-full rounded-btn bg-volt px-4 py-4 text-base font-black text-onvolt">
                {mineToday.some((s) => s.planKey === plan.key) ? "Resume" : plan.kind === "recover" ? "Log it" : "Start session"}
              </button>
            </form>
          )}
        </InkCard>

        <div className="flex min-w-0 flex-col gap-4">
          {/* Training partner */}
          {partner && (
            <Card className="flex items-center gap-3 p-4">
              <Avatar initials={partner.initials} size={40} done={partnerToday.some((s) => s.status === "done")} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold">{partner.displayName}</p>
                <p className="text-xs font-semibold text-muted">
                  {partnerToday.length === 0
                    ? "Hasn't trained yet today"
                    : partnerToday.map((s) => (s.status === "done" ? `Finished ${s.title} · ${fmtTime(Math.round((new Date(s.finishedAt!).getTime() - new Date(s.startedAt).getTime()) / 1000))}` : `In the middle of ${s.title}`)).join(" · ")}
                </p>
              </div>
              <p className="text-right text-xs font-bold text-muted">
                {week.filter((d) => weekDone(partner.id, d.date)).length} this week
              </p>
            </Card>
          )}

          {/* This week */}
          <Card className="p-4">
            <div className="flex items-baseline justify-between">
              <p className="eyebrow">This week</p>
              <p className="text-xs font-bold text-muted">{doneCount} of {week.filter((d) => d.plan.kind !== "recover").length} sessions</p>
            </div>
            <p className="mt-1 text-xs font-medium text-muted">{PHASE_NOTE[info.phase]}</p>
            <ul className="mt-3 grid grid-cols-7 gap-1.5">
              {week.map(({ date, plan: p }) => {
                const isToday = date === today;
                const mineDone = weekDone(me.id, date);
                const theirs = partner ? weekDone(partner.id, date) : false;
                return (
                  <li key={date}>
                    <form action={startPlanned.bind(null, date)}>
                      <button
                        disabled={date >= today || mineDone}
                        title={date < today && !mineDone ? `Do ${DOW[p.dow]}'s session today` : undefined}
                        className={`flex h-[92px] w-full flex-col items-center justify-between rounded-[10px] border px-1 py-2 ${isToday ? "border-ink border-2" : "border-line"} ${mineDone ? "bg-inv text-oninv" : "bg-card"}`}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">{DOW[p.dow]}</span>
                        <span className="text-center text-[10px] font-extrabold leading-tight">{p.title.split(/[ +:]/)[0]}</span>
                        <span className="flex gap-0.5">
                          <i className={`h-1.5 w-1.5 rounded-full ${mineDone ? "bg-volt" : "bg-ring"}`} title={me.displayName} />
                          {partner && <i className={`h-1.5 w-1.5 rounded-full ${theirs ? (mineDone ? "bg-oninv" : "bg-ink") : "bg-ring"}`} title={partner.displayName} />}
                        </span>
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] font-medium text-muted">Missed a day? Tap it to do that session today.</p>
          </Card>

          {recentPrs.length > 0 && (
            <Card className="p-4">
              <p className="eyebrow">Recent PRs</p>
              <ul className="mt-1">
                {recentPrs.map((r, i) => (
                  <li key={i} className="flex items-center justify-between border-t border-line py-2 text-sm first:border-0">
                    <Link href={`/gym/lift/${r.exerciseKey}`} className="font-bold">{exercise(r.exerciseKey).name}</Link>
                    <span className="font-semibold text-muted">
                      {r.weight ? `${r.weight} lb` : ""}{r.reps ? ` x ${r.reps}` : ""}{r.meters && !r.reps ? ` ${r.meters} m` : ""}{r.seconds ? ` in ${fmtTime(r.seconds)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-4">
            <p className="eyebrow">Own workout</p>
            <p className="mt-1 text-xs font-medium text-muted">Off-plan day? Build it as you go. It still counts for Vitality and PRs.</p>
            <form action={startOwn} className="mt-3 flex gap-2">
              <input name="title" placeholder="Arms + abs" className="min-w-0 flex-1 rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" />
              <button className="rounded-btn bg-inv px-4 text-sm font-black text-oninv">Start</button>
            </form>
          </Card>
        </div>
      </div>
    </main>
  );
}
