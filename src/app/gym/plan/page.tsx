import { Card } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { gym } from "@/lib/gym/data";
import { DIVISION_LABEL, exercise, kgToLb, raceWeightsKg, RACE } from "@/lib/gym/library";
import { addDays, fmtPace, MAIN_LIFT_LABEL, paces, PHASE_LABEL, PHASE_NOTE, weekInfo, weekPlan, type MainLift } from "@/lib/gym/program";
import { bestE1rm, fmtTime, itemsFor, targetText } from "@/lib/gym/progress";
import { gymPeople, sexHint } from "@/lib/gym/who";
import { isDemo } from "@/lib/store";
import { saveProfile } from "../actions";
import { GymHeader } from "../gym-ui";

const field = "h-11 w-full rounded-btn border border-line bg-canvas px-3 text-sm font-semibold";
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default async function GymPlan({ searchParams }: PageProps<"/gym/plan">) {
  const { me, partner } = await gymPeople();
  if (!me) return null;
  const saved = (await searchParams).saved;
  const today = todayISO();
  const [profile, history] = await Promise.all([gym.profile(me.id, sexHint(me)), gym.history(me.id)]);
  const info = weekInfo(profile, today);
  const pc = paces(profile.fiveKs);
  const kg = raceWeightsKg(profile.sex, profile.division);
  const weeks = [weekPlan(profile, today), weekPlan(profile, addDays(today, 7))];
  const est = (l: MainLift, key: string) => Math.round(bestE1rm(history.filter((r) => r.exerciseKey === key)) * 0.9 / 5) * 5;
  const lifts: [MainLift, string][] = [["squat", "back_squat"], ["bench", "bench_press"], ["deadlift", "deadlift"], ["press", "ohp"]];

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-14 pt-[max(22px,env(safe-area-inset-top))]">
      <GymHeader active="plan" initials={me.initials} name={me.displayName} demo={isDemo} partnerSlug={partner?.slug} />

      <Card className="p-4">
        <p className="eyebrow">The program</p>
        <p className="display mt-1 text-[24px]">Workman Hybrid</p>
        <p className="mt-1 text-sm font-medium text-muted">
          Six days: lower strength, run intervals + upper push, Hyrox engine, lower hinge + sleds, upper pull + Zone 2, and a Saturday Hyrox session to do together. Sunday is rest. Main lifts climb for three weeks, then back off for one.
        </p>
        <p className="mt-2 text-sm font-bold">
          Week {info.week} · {PHASE_LABEL[info.phase]}{info.deload ? " · Deload" : ""}
          {info.weeksToRace !== null ? ` · ${info.weeksToRace} weeks to race` : ""}
        </p>
        <p className="text-xs font-medium text-muted">{PHASE_NOTE[info.phase]}</p>
      </Card>

      {weeks.map((wk, wi) => (
        <Card key={wi} className="p-4">
          <p className="eyebrow">{wi === 0 ? "This week" : "Next week"}</p>
          <ul className="mt-1">
            {wk.map(({ date, plan }) => {
              const items = itemsFor(plan, profile, history);
              return (
                <li key={date} className="border-t border-line first:border-0">
                  <details open={date === today}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-2.5">
                      <span>
                        <span className="block text-[11px] font-bold uppercase tracking-wide text-muted">{DOW[plan.dow]}{date === today ? " · Today" : ""}</span>
                        <span className="block text-[15px] font-extrabold">{plan.title}</span>
                      </span>
                      <span className="text-xs font-bold text-muted">{plan.minutes} min</span>
                    </summary>
                    <ul className="pb-3">
                      {items.map((i, n) => (
                        <li key={n} className="flex justify-between gap-3 py-1 text-[13px]">
                          <span className="font-semibold">{exercise(i.key).name}</span>
                          <span className="text-right font-bold text-muted">{targetText(i)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      <Card className="p-4">
        <p className="eyebrow">Race weights · {DIVISION_LABEL[profile.division]} · {profile.sex === "f" ? "Women" : "Men"}</p>
        <ul className="mt-1">
          {RACE.map((s) => (
            <li key={s.key} className="flex justify-between border-t border-line py-2 text-sm first:border-0">
              <span className="font-bold">{s.label}</span>
              <span className="font-semibold text-muted">
                {s.meters ? `${s.meters} m` : `${s.reps} reps`}
                {kg[s.key] ? ` @ ${kg[s.key]} kg (${kgToLb(kg[s.key])} lb)${s.key === "farmers_carry" ? " each" : ""}` : ""}
              </span>
            </li>
          ))}
        </ul>
        {pc && (
          <p className="mt-3 border-t border-line pt-3 text-xs font-semibold text-muted">
            Your paces from a {fmtTime(profile.fiveKs)} 5k: intervals {fmtPace(pc.interval)}, threshold {fmtPace(pc.threshold)}, Hyrox runs {fmtPace(pc.hyrox)}, Zone 2 {fmtPace(pc.zone2)}.
          </p>
        )}
      </Card>

      <Card className="p-4" >
        <p className="eyebrow" id="settings">Your settings</p>
        {saved && <p className="mt-2 rounded-btn bg-volt px-3 py-2 text-sm font-extrabold text-onvolt">Saved. The plan has re-timed itself.</p>}
        <form action={saveProfile} className="mt-3 grid grid-cols-2 gap-3">
          <label className="col-span-2 text-xs font-bold uppercase text-muted">Race
            <input name="race_name" defaultValue={profile.raceName ?? ""} placeholder="Hyrox Denver" className={`${field} mt-1`} />
          </label>
          <label className="text-xs font-bold uppercase text-muted">Race date
            <input name="race_on" type="date" defaultValue={profile.raceOn ?? ""} className={`${field} mt-1`} />
          </label>
          <label className="text-xs font-bold uppercase text-muted">Division
            <select name="division" defaultValue={profile.division} className={`${field} mt-1`}>
              <option value="open">Open</option>
              <option value="pro">Pro</option>
              <option value="doubles">Mixed doubles</option>
            </select>
          </label>
          <label className="text-xs font-bold uppercase text-muted">Category
            <select name="sex" defaultValue={profile.sex} className={`${field} mt-1`}>
              <option value="m">Men</option>
              <option value="f">Women</option>
            </select>
          </label>
          <label className="text-xs font-bold uppercase text-muted">Recent 5k
            <input name="five_k" defaultValue={profile.fiveKs ? fmtTime(profile.fiveKs) : ""} placeholder="24:30" inputMode="numeric" className={`${field} mt-1`} />
          </label>
          <p className="col-span-2 -mb-1 mt-1 text-xs font-bold uppercase text-muted">Training maxes (lb)</p>
          <p className="col-span-2 -mt-2 text-[11px] font-medium text-muted">About 90% of your true 1-rep max. Leave blank and the app works it out from what you log.</p>
          {lifts.map(([l, key]) => (
            <label key={l} className="text-xs font-bold uppercase text-muted">{MAIN_LIFT_LABEL[l]}
              <input name={`tm_${l}`} defaultValue={profile.tm[l] ?? ""} placeholder={est(l, key) ? `${est(l, key)} from your logs` : "e.g. 225"} inputMode="numeric" className={`${field} mt-1`} />
            </label>
          ))}
          <label className="col-span-2 text-xs font-bold uppercase text-muted">Program started (week 1)
            <input name="start_on" type="date" defaultValue={profile.startOn} className={`${field} mt-1`} />
          </label>
          <button className="col-span-2 h-12 rounded-btn bg-volt text-sm font-black uppercase italic text-onvolt">Save</button>
        </form>
      </Card>
    </main>
  );
}
