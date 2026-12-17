import Link from "next/link";
import { UpNext, upNextData } from "@/components/calendar/up-next";
import { Avatar, Card, InkCard, Segments, VoltBar } from "@/components/ui";
import { currentPart, getDays } from "@/lib/board";
import { hourNow, longDate, TZ, weekStartISO } from "@/lib/dates";
import { family } from "@/lib/family";
import { pillarWeek } from "@/lib/insights";
import { isDemo, store } from "@/lib/store";
import { dollars, PILLAR_LABEL, PILLAR_LETTER, PILLARS } from "@/lib/types";
import { KitchenTraining } from "@/components/training/training-card";
import { athletes } from "@/lib/training/load";
import { KitchenReading, KitchenShelves } from "@/components/reading/cards";
import { loadReading } from "@/lib/reading";
import { features } from "@/lib/features";

function greeting() {
  const h = hourNow();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function KitchenBoard() {
  // Everything in one parallel round: the MVSCL bars start as soon as the jobs list arrives.
  void upNextData().catch(() => {}); // starts the calendar card's queries now; the card reads the same result
  const respP = store.responsibilities();
  // Switched-off features don't load at all.
  const onP = features();
  const [days, goals, gigs, training, goalPts, on, week, note, read] = await Promise.all([
    getDays(),
    family.goals(),
    family.gigs(),
    athletes(),
    family.goalPoints(),
    onP,
    onP.then((f) => (f.mvscl ? pillarWeek(respP) : null)),
    onP.then((f) => (f.faith ? family.weeklyNote(weekStartISO()) : null)),
    onP.then((f) => (f.reading ? loadReading() : null)),
  ]);
  const trainingRows = days
    .filter((d) => training.has(d.person.id))
    .map((d) => ({ slug: d.person.slug, name: d.person.displayName, initials: d.person.initials, a: training.get(d.person.id)! }));
  const crew = days.filter((d) => d.total > 0);
  const part = currentPart();
  const { weekday, date } = longDate();
  const familyGoal = goals.find((g) => g.personId === null);
  const openGigs = gigs.filter((g) => g.status === "open");
  const nowTime = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date());

  const weakest = week ? [...PILLARS].filter((p) => week[p].due > 0).sort((a, b) => week[a].done / week[a].due - week[b].done / week[b].due)[0] : null;

  return (
    <main className="mx-auto grid min-h-dvh max-w-[1240px] grid-cols-1 gap-5 px-5 pb-8 pt-[max(22px,env(safe-area-inset-top))] md:px-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-4">
        <header className="flex items-center justify-between gap-3">
          <span className="display text-[20px]">Workman</span>
          <span className="text-right text-sm font-semibold text-muted">
            {weekday.slice(0, 3)}, {date} <b className="text-ink">{nowTime}</b>
            {isDemo && <span className="eyebrow ml-3">Demo</span>}
          </span>
        </header>
        <h1 className="display text-[40px] md:text-[46px]">{greeting()}</h1>

        {familyGoal && (
          <InkCard className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">Family goal</p>
                <p className="display mt-2 text-[34px] md:text-[40px]">{familyGoal.title}</p>
                {familyGoal.detail && <p className="mt-1 text-sm text-[#D6D7D9]">{familyGoal.detail}</p>}
              </div>
              {familyGoal.targetCents ? (
                <div className="flex-none text-right">
                  <p className="display text-[44px] md:text-[56px]">{dollars(familyGoal.savedCents)}</p>
                  <p className="text-[13px] text-[#D6D7D9]">of {dollars(familyGoal.targetCents)}</p>
                </div>
              ) : null}
            </div>
            {familyGoal.targetCents ? <div className="mt-5"><VoltBar pct={(familyGoal.savedCents / familyGoal.targetCents) * 100} /></div> : null}
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link href="/gigs" className="rounded-btn bg-volt px-4 py-3 text-sm font-black uppercase italic text-onvolt">
                {openGigs.length === 1 ? "See 1 open gig" : `See ${openGigs.length} open gigs`}
              </Link>
              <span className="rounded-btn border border-[#5E6066] px-4 py-3 text-sm font-bold">
                {(() => {
                  const n = gigs.filter((g) => g.goalId === familyGoal.id && g.status === "open").length;
                  return n === 1 ? "1 gig pays into this" : `${n} gigs pay into this`;
                })()}
              </span>
            </div>
          </InkCard>
        )}

        <section aria-label="Tap your card to start" className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {crew.map(({ person, items, done, total }) => {
            const left = total - done;
            const goal = goals.find((g) => g.personId === person.id && g.targetPoints);
            const pts = goal ? Math.min(goalPts.get(goal.id) ?? 0, goal.targetPoints!) : 0;
            const next = items.find((i) => !i.done && i.part === part) ?? items.find((i) => !i.done && i.part !== "weekly");
            return (
              <Link key={person.id} href={`/who/${person.slug}`} className="flex flex-col gap-3 rounded-card border border-line bg-card p-4 transition active:scale-[0.98]">
                <Avatar initials={person.initials} size={40} done={left === 0} />
                <div>
                  <p className="text-base font-extrabold">{person.displayName}</p>
                  <p className="mt-0.5 text-[13px] font-bold">{left === 0 ? "All done" : `${left} left`}</p>
                  <p className="line-clamp-1 text-xs text-muted">{left === 0 ? "Clear to earn" : next?.title}</p>
                </div>
                <Segments done={done} total={total} />
                {goal && (
                  <p className="-mt-1 truncate text-[11px] font-extrabold uppercase tracking-wide text-muted">
                    {pts >= goal.targetPoints! ? "Goal hit" : `${pts} of ${goal.targetPoints} pts`}
                  </p>
                )}
              </Link>
            );
          })}
        </section>
        <p className="eyebrow">Tap your card to check off jobs. Every job is a point toward your goal.</p>

        {openGigs.length > 0 && (
          <section aria-label="Open gigs">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="display text-[22px]">Open gigs</h2>
              <Link href="/gigs" className="eyebrow">All gigs →</Link>
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
              {openGigs.slice(0, 3).map((g) => (
                <Link key={g.id} href="/gigs" className="flex flex-col gap-1 rounded-card border border-line bg-card p-4">
                  <span className="display text-[34px]">{dollars(g.payCents)}</span>
                  <span className="text-[15px] font-extrabold leading-tight">{g.title}</span>
                  <span className="text-xs text-muted">
                    {g.goalId && g.goalId === familyGoal?.id ? `Pays into ${familyGoal.title}` : g.dueLabel ?? PILLAR_LABEL[g.pillar]}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {read && <KitchenShelves books={read.books} logs={read.logs} people={days.map((d) => d.person)} />}
      </div>

      <aside className="flex min-w-0 flex-col gap-3.5">
        <UpNext />

        <KitchenTraining rows={trainingRows} />

        {read && <KitchenReading books={read.books} logs={read.logs} trail={read.trail} people={days.map((d) => d.person)} />}

        {week && (
        <Card className="px-[18px] py-4">
          <div className="flex justify-between">
            <span className="eyebrow">MVSCL this week</span>
            <span className="text-xs font-bold text-muted">Family</span>
          </div>
          <div className="mt-2.5 grid grid-cols-5">
            {PILLARS.map((p) => {
              const pct = week[p].due ? Math.round((week[p].done / week[p].due) * 100) : 0;
              return (
                <div key={p} className="text-center" title={`${PILLAR_LABEL[p]}: ${week[p].done} of ${week[p].due}`}>
                  <p className="display text-[18px]">{PILLAR_LETTER[p]}</p>
                  <div className="relative mx-auto mt-1.5 h-14 w-4 overflow-hidden rounded bg-soft">
                    <i className="absolute inset-x-0 bottom-0 bg-ink" style={{ height: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          {weakest && <p className="mt-2.5 text-[13px] text-muted">{PILLAR_LABEL[weakest]} needs the most love this week.</p>}
        </Card>
        )}

        {on.faith && (
        <Card className="flex-1 px-[18px] py-4">
          <p className="eyebrow">Come, Follow Me</p>
          {note ? (
            <>
              <p className="mt-2 text-base font-extrabold leading-snug">{note.heading}</p>
              {note.body && <p className="mt-1.5 text-[13px] text-muted">{note.body}</p>}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">This week&apos;s lesson goes here. Add it from the Parents page on your phone.</p>
          )}
        </Card>
        )}

        <Link href="/parents" className="eyebrow mt-auto self-end">Parents</Link>
      </aside>
    </main>
  );
}
