import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { addHabit, addSeasonGoal, removeHabit, startHabits } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Card, InkCard } from "@/components/ui";
import { viewer } from "@/lib/acting";
import { todayISO, weekStartISO } from "@/lib/dates";
import { family } from "@/lib/family";
import { addDays, moodTrend, MOOD_SCORE, mvscl, RATING_LABEL, type Checkin, type Rating } from "@/lib/mvscl";
import { store } from "@/lib/store";
import { PILLAR_LABEL, PILLAR_LETTER, PILLARS, type Mood, type Person } from "@/lib/types";
import { HabitRow } from "./habit-row";

export default async function MvsclPage({ searchParams }: PageProps<"/mvscl">) {
  await requireFeature("mvscl");
  const v = await viewer();
  if (!v) return <KitchenCheckins />;
  const saved = (await searchParams).saved === "1";
  const today = todayISO();
  const week = weekStartISO();
  const since = addDays(week, -35);
  // Parents also see the family pulse; its mood history loads in the same round.
  const moodsP = v.role === "parent" ? mvscl.moodHistory(45) : null;
  const { gym } = await import("@/lib/gym/data");
  const [habits, logs, checkins, goals, sessions] = await Promise.all([
    mvscl.habits(v.id),
    mvscl.habitLogs(v.id, addDays(today, -60)),
    mvscl.checkins(since),
    family.goals(),
    gym.sessions([v.id], addDays(today, -60)).catch(() => []),
  ]);
  // A finished workout in the gym app checks off the Vitality habit for that day.
  const workouts = new Set(sessions.filter((x) => x.status === "done").map((x) => x.onDate));
  for (const h of habits) if (h.pillar === "vitality") for (const d of workouts) logs.get(h.id)?.add(d);
  const mine = checkins.filter((c) => c.personId === v.id);
  const thisWeek = mine.find((c) => c.weekOf === week);
  const grown = v.role === "parent" || v.role === "teen";

  // Streak: days in a row with every habit done. Today counts once it's finished.
  const allDone = (d: string) => habits.length > 0 && habits.every((h) => logs.get(h.id)?.has(d));
  let streak = allDone(today) ? 1 : 0;
  for (let d = addDays(today, -1); allDone(d); d = addDays(d, -1)) streak++;
  const doneToday = habits.filter((h) => logs.get(h.id)?.has(today)).length;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const seasonGoals = goals.filter((g) => g.personId === v.id && g.pillar);

  return (
    <main className="mx-auto flex max-w-[1080px] flex-col gap-3.5 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))] md:px-8">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{v.displayName} · MVSCL</p>
          <h1 className="display mt-1 text-[38px] md:text-[48px]">{grown ? "Lead yourself first" : "My week"}</h1>
        </div>
        {streak > 0 && <span className="mb-1 whitespace-nowrap rounded-full bg-volt px-3 py-1 text-xs font-extrabold text-onvolt">{streak}-day streak</span>}
      </header>
      {saved && (
        <p role="status" className="rounded-card border border-line bg-card px-4 py-3 text-[14px] font-bold">
          Check-in saved. Bring your focus to the huddle.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-[1.1fr_1fr]">
        <div className="flex min-w-0 flex-col gap-3.5">
          {grown && (
            <InkCard className="p-[18px]">
              <div className="flex items-baseline justify-between">
                <p className="display text-[24px]">Today</p>
                <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-white/60">
                  {habits.length ? `${doneToday} of ${habits.length}` : "Mind · Vitality · Soul · Character · Legacy"}
                </p>
              </div>
              {habits.length ? (
                <ul className="mt-2">
                  {PILLARS.flatMap((p) => habits.filter((h) => h.pillar === p)).map((h) => (
                    <HabitRow key={h.id} id={h.id} letter={PILLAR_LETTER[h.pillar]} title={h.title} done={Boolean(logs.get(h.id)?.has(today))} />
                  ))}
                </ul>
              ) : (
                <form action={startHabits} className="mt-3">
                  <p className="text-[14px] text-white/75">One small daily habit per pillar. Start with five and change them anytime.</p>
                  <SubmitButton pending="Starting" className="mt-3 h-12 w-full rounded-btn bg-white text-[14px] font-black uppercase italic text-[#111214]">
                    Start my five habits
                  </SubmitButton>
                </form>
              )}
            </InkCard>
          )}

          <WeekCard checkin={thisWeek} kid={!grown} />

          {grown && (
            <Card className="p-4">
              <div className="flex items-baseline justify-between">
                <h2 className="display text-[22px]">Season goals</h2>
                <span className="eyebrow">Last 7 days</span>
              </div>
              <ul className="mt-2">
                {seasonGoals.map((g) => {
                  const pillarHabits = habits.filter((h) => h.pillar === g.pillar);
                  const pct = g.targetCount ? ((g.bestCount ?? 0) / g.targetCount) * 100 : g.targetCents ? (g.savedCents / g.targetCents) * 100 : null;
                  return (
                    <li key={g.id} className="border-t border-line py-3 first:border-0">
                      <div className="flex items-center gap-3">
                        <span className="grid h-7 w-7 flex-none place-items-center rounded-[6px] border-[1.5px] border-ink text-[12px] font-black italic">{PILLAR_LETTER[g.pillar!]}</span>
                        <span className="min-w-0 flex-1 text-[15px] font-bold">{g.title}</span>
                        <span className="flex gap-1" aria-label={`${PILLAR_LABEL[g.pillar!]} habit, last 7 days`}>
                          {last7.map((d) => {
                            const hit = pillarHabits.some((h) => logs.get(h.id)?.has(d));
                            return <i key={d} className={`h-2.5 w-2.5 rounded-full ${hit ? "bg-ink" : "bg-ring"}`} />;
                          })}
                        </span>
                      </div>
                      {pct !== null && (
                        <div className="ml-10 mt-2 h-[6px] overflow-hidden rounded-[3px] bg-soft">
                          <div className="h-full bg-ink" style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {seasonGoals.length === 0 && <p className="text-[14px] text-muted">Name one goal for this season and tie it to a pillar.</p>}
              <form action={addSeasonGoal} className="mt-3 flex gap-2">
                <input name="title" required maxLength={80} placeholder="New season goal" className="h-11 min-w-0 flex-1 rounded-btn border border-line bg-canvas px-3 text-[15px] outline-none focus:border-ink" />
                <PillarSelect />
                <SubmitButton pending="Adding" className="h-11 rounded-btn bg-inv px-4 text-[13px] font-extrabold uppercase text-oninv">Add</SubmitButton>
              </form>
            </Card>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3.5">
          <History checkins={mine} week={week} />
          {grown && habits.length > 0 && (
            <Card className="p-4">
              <details>
                <summary className="cursor-pointer list-none">
                  <span className="display text-[20px]">Edit my habits</span>
                </summary>
                <ul className="mt-2">
                  {habits.map((h) => (
                    <li key={h.id} className="flex items-center gap-3 border-t border-line py-2 first:border-0">
                      <span className="w-6 text-[13px] font-black italic">{PILLAR_LETTER[h.pillar]}</span>
                      <span className="flex-1 text-[14px] font-semibold">{h.title}</span>
                      <form action={removeHabit.bind(null, h.id)}>
                        <button className="text-[12px] font-bold uppercase text-muted">Remove</button>
                      </form>
                    </li>
                  ))}
                </ul>
                <form action={addHabit} className="mt-2 flex gap-2">
                  <input name="title" required maxLength={80} placeholder="New habit" className="h-11 min-w-0 flex-1 rounded-btn border border-line bg-canvas px-3 text-[15px] outline-none focus:border-ink" />
                  <PillarSelect />
                  <SubmitButton pending="Adding" className="h-11 rounded-btn bg-inv px-4 text-[13px] font-extrabold uppercase text-oninv">Add</SubmitButton>
                </form>
              </details>
            </Card>
          )}
        </div>
      </div>

      {v.role === "parent" && <FamilyPulse me={v} checkins={checkins} week={week} moodsP={moodsP!} />}
    </main>
  );
}

function PillarSelect() {
  return (
    <select name="pillar" required aria-label="Pillar" className="h-11 rounded-btn border border-line bg-canvas px-2 text-[14px] font-bold">
      {PILLARS.map((p) => (
        <option key={p} value={p}>{PILLAR_LABEL[p]}</option>
      ))}
    </select>
  );
}

const SHADE: Record<Rating, string> = { 3: "bg-ink text-oninv", 2: "bg-ring text-ink", 1: "border-[1.5px] border-dashed border-ink/50 text-ink" };

function WeekCard({ checkin, kid }: { checkin?: Checkin; kid: boolean }) {
  if (!checkin)
    return (
      <Card className="p-4">
        <p className="eyebrow">This week</p>
        <h2 className="display mt-1 text-[24px]">Sunday review</h2>
        <p className="mt-1 text-[14px] text-muted">
          {kid ? "Five quick taps about your week, then one thing to work on." : "Rate each pillar, answer a question if you want, pick next week's focus."}
        </p>
        <Link href="/mvscl/review" className="mt-3 flex h-12 items-center justify-center rounded-btn bg-inv text-[14px] font-black uppercase italic text-oninv">
          Start my review
        </Link>
      </Card>
    );
  return (
    <Card className="p-4">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">This week · checked in</p>
        <Link href="/mvscl/review" className="text-[12px] font-bold uppercase text-muted">Edit</Link>
      </div>
      <ul className="mt-2 grid grid-cols-5 gap-1.5">
        {PILLARS.map((p) => {
          const r = checkin.ratings[p];
          return (
            <li key={p} className={`rounded-btn px-1 py-2 text-center ${r ? SHADE[r] : "bg-soft"}`}>
              <p className="text-[16px] font-black italic">{PILLAR_LETTER[p]}</p>
              <p className="text-[9px] font-bold uppercase leading-tight sm:text-[10px]">{r ? RATING_LABEL[r] : "-"}</p>
            </li>
          );
        })}
      </ul>
      {checkin.focusPillar && (
        <p className="mt-3 text-[14px]">
          <span className="font-extrabold">Focus: {PILLAR_LABEL[checkin.focusPillar]}.</span> {checkin.focusText}
        </p>
      )}
    </Card>
  );
}

function History({ checkins, week }: { checkins: Checkin[]; week: string }) {
  const weeks = Array.from({ length: 6 }, (_, i) => addDays(week, -7 * (5 - i)));
  return (
    <Card className="p-4">
      <h2 className="display text-[22px]">Last six weeks</h2>
      <table className="mt-3 w-full border-separate border-spacing-1">
        <thead>
          <tr>
            <th className="sr-only">Pillar</th>
            {weeks.map((w, i) => (
              <th key={w} className="text-[10px] font-bold uppercase text-muted">{i === 5 ? "Now" : `${5 - i}w`}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PILLARS.map((p) => (
            <tr key={p}>
              <th scope="row" className="w-20 text-left text-[12px] font-extrabold uppercase">{PILLAR_LABEL[p]}</th>
              {weeks.map((w) => {
                const r = checkins.find((c) => c.weekOf === w)?.ratings[p];
                return (
                  <td key={w} title={r ? RATING_LABEL[r] : "No check-in"}>
                    <div className={`h-6 rounded-[5px] ${r ? SHADE[r] : "bg-soft"}`} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 flex flex-wrap gap-3 text-[11px] font-semibold text-muted">
        {([3, 2, 1] as Rating[]).map((r) => (
          <span key={r} className="flex items-center gap-1.5"><i className={`inline-block h-3 w-3 rounded-[3px] ${SHADE[r]}`} />{RATING_LABEL[r]}</span>
        ))}
      </p>
    </Card>
  );
}

async function FamilyPulse({ me, checkins, week, moodsP }: { me: Person; checkins: Checkin[]; week: string; moodsP: ReturnType<typeof mvscl.moodHistory> }) {
  const [people, moods] = await Promise.all([store.people(), moodsP]);
  const others = people.filter((p) => p.id !== me.id && p.role !== "little");
  const littles = people.filter((p) => p.role === "little");
  const notes = checkins.filter((c) => c.weekOf >= addDays(week, -7) && c.personId !== me.id).flatMap((c) => c.notes.map((n) => ({ ...n, personId: c.personId, weekOf: c.weekOf })));
  const rows = [...others, ...littles].map((p) => ({ p, trend: moodTrend(moods, p.id), last: checkins.find((c) => c.personId === p.id) }));
  const flagged = rows.filter((r) => r.trend.dip);

  return (
    <section className="flex flex-col gap-3.5">
      <div className="mt-3 flex items-end justify-between">
        <h2 className="display text-[30px]">Family pulse</h2>
        <span className="eyebrow">Parents only</span>
      </div>
      {flagged.map(({ p }) => (
        <InkCard key={p.id} className="flex items-center gap-4 p-4">
          <Avatar initials={p.initials} size={44} />
          <div className="flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">Mood dip · 2 weeks</p>
            <p className="mt-1 text-[16px] font-bold">{p.displayName} has been lower than usual. A one-on-one this week could help.</p>
          </div>
        </InkCard>
      ))}
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map(({ p, trend, last }) => (
          <Card key={p.id} className="p-4">
            <div className="flex items-center gap-3">
              <Avatar initials={p.initials} size={40} />
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-extrabold">{p.displayName}</p>
                <p className="text-[12px] font-semibold text-muted">
                  {last?.weekOf === week ? "Checked in this week" : last ? "Not checked in yet this week" : "No check-ins yet"}
                </p>
              </div>
              <MoodBars days={trend.last7} />
            </div>
            {last && (
              <ul className="mt-3 grid grid-cols-5 gap-1">
                {PILLARS.map((pl) => {
                  const r = last.ratings[pl];
                  return (
                    <li key={pl} className={`rounded-[6px] py-1 text-center text-[12px] font-black italic ${r ? SHADE[r] : "bg-soft"}`} title={`${PILLAR_LABEL[pl]}: ${r ? RATING_LABEL[r] : "-"}`}>
                      {PILLAR_LETTER[pl]}
                    </li>
                  );
                })}
              </ul>
            )}
            {last?.focusPillar && (
              <p className="mt-2 text-[13px]"><span className="font-extrabold">Focus: {PILLAR_LABEL[last.focusPillar]}.</span> {last.focusText}</p>
            )}
            {notes.filter((n) => n.personId === p.id && !n.private).map((n) => (
              <blockquote key={`${n.weekOf}${n.pillar}`} className="mt-2 border-l-2 border-ink pl-3 text-[13px]">
                <p className="font-bold text-muted">{n.question}</p>
                <p className="mt-0.5">{n.answer}</p>
              </blockquote>
            ))}
          </Card>
        ))}
      </div>
    </section>
  );
}

const MOOD_WORD: Record<Mood, string> = { rough: "Rough", meh: "Meh", okay: "Okay", good: "Good", great: "Great" };

function MoodBars({ days }: { days: (Mood | null)[] }) {
  return (
    <div className="flex h-8 items-end gap-[3px]" role="img" aria-label={`Mood, last 7 days: ${days.map((d) => (d ? MOOD_WORD[d] : "no tap")).join(", ")}`}>
      {days.map((d, i) => (
        <i key={i} className={`w-[6px] rounded-[2px] ${d ? (MOOD_SCORE[d] <= 2 ? "bg-muted" : "bg-ink") : "bg-ring"}`} style={{ height: d ? `${MOOD_SCORE[d] * 20}%` : "12%" }} />
      ))}
    </div>
  );
}

/** Kitchen iPad: who has done the Sunday review. Tap a name, enter a PIN, review. */
async function KitchenCheckins() {
  const week = weekStartISO();
  const [people, done] = await Promise.all([store.people(), mvscl.checkedIn(week)]);
  const count = people.filter((p) => done.has(p.id)).length;
  return (
    <main className="mx-auto flex max-w-[1080px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))] md:px-8">
      <header>
        <p className="eyebrow">MVSCL · Sunday review</p>
        <h1 className="display mt-1 text-[40px] md:text-[52px]">Check in for the week</h1>
        <p className="mt-2 text-[15px] font-semibold text-muted">
          {count === people.length ? "Everyone's in. Bring your focus to the huddle." : `${count} of ${people.length} checked in. Tap your name to rate your week.`}
        </p>
      </header>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {people.map((p) => {
          const isIn = done.has(p.id);
          return (
            <li key={p.id}>
              <Link href={`/who/${p.slug}?next=/mvscl/review`} className="flex items-center gap-3 rounded-card border border-line bg-card p-4">
                <Avatar initials={p.initials} size={52} done={isIn} />
                <div className="min-w-0 flex-1">
                  <p className="display text-[24px]">{p.displayName}</p>
                  <p className="text-[12px] font-bold uppercase tracking-wide text-muted">{isIn ? "Checked in" : "Tap to check in"}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <section className="rounded-card bg-[#111214] p-5 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">How it works</p>
        <p className="mt-2 text-[15px]">
          Rate Mind, Vitality, Soul, Character and Legacy: strong, steady or needs love. Answer one question if you want. Pick one thing to work on next week.
        </p>
      </section>
    </main>
  );
}
