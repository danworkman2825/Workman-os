import Link from "next/link";
import { CalendarDays, ClipboardList, GraduationCap, HeartHandshake, ListChecks, Moon, Shuffle, SlidersHorizontal, Sun, Timer } from "lucide-react";
import { doneForNow, payGig, setTheme } from "@/app/actions";
import { goalReached } from "@/app/core-actions";
import { checkHomework } from "@/app/homework-actions";
import { EnablePush } from "@/components/enable-push";
import { SubmitButton } from "@/components/submit-button";
import { Avatar, Card, colorFor, InkCard, Puck, Segments, Shortcut, TONE } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { getDays } from "@/lib/board";
import { draftDue, draftInfo } from "@/lib/draft";
import { hoursFromNow, longDate } from "@/lib/dates";
import { family } from "@/lib/family";
import { hasHomework, homeworkDone, isSchoolDay } from "@/lib/homework";
import { moodTrend, mvscl } from "@/lib/mvscl";
import { prizes } from "@/lib/prizes";
import { store } from "@/lib/store";
import { dollars, type Person } from "@/lib/types";
import { features } from "@/lib/features";
import { loadReading } from "@/lib/reading";
import { gradeText, schoolGlance } from "@/lib/school";
import { BookYes, RewardGiven } from "./reading-parts";
import { loadHomeworkParents } from "./homework-card";
import { WellbeingCard } from "./core-cards";
import { cookies } from "next/headers";

/**
 * Parents: what needs you today, at the top, with one button each. Everything you set up once in a
 * while (goals, gigs, the family goal, PINs, features) is on Parents › Manage.
 */
export default async function Parents() {
  // Start the data with the sign-in check (one round trip, not two). Row security still
  // limits what comes back, and nothing renders until the check passes.
  const peopleP = store.people();
  const dataP = Promise.all([
    getDays(),
    family.goals(),
    family.gigs(),
    family.events(hoursFromNow(-1), hoursFromNow(14 * 24)),
    prizes.gigPoints(),
    family.goalPoints(),
    mvscl.moodHistory(42).catch(() => []),
    draftInfo(),
    features().then((f) => (f.reading ? loadReading() : null)),
    schoolGlance().catch(() => null),
  ]);
  const homeworkP = loadHomeworkParents();
  homeworkP.catch(() => {});
  dataP.catch(() => {});
  const [people, parent, me] = await Promise.all([peopleP, currentParent(), store.me()]);

  if (!parent && me) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
        <Link href="/" className="text-[14px] font-bold text-muted">← Board</Link>
        <h1 className="display text-[40px]">Parents</h1>
        <p className="text-base text-muted">Payday, gigs, goals and the calendar live on Workman on your phone, signed in as Dad or Mom.</p>
      </main>
    );
  }
  if (!parent) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
        <Link href="/" className="text-[14px] font-bold text-muted">← Board</Link>
        <h1 className="display text-[40px]">Parents</h1>
        <p className="text-[15px] text-muted">Who&apos;s editing?</p>
        <div className="grid grid-cols-2 gap-3">
          {people.filter((p) => p.role === "parent").map((p) => (
            <Link key={p.id} href={`/who/${p.slug}`} className="flex flex-col items-center gap-3 rounded-card border border-line bg-card p-5">
              <Avatar initials={p.initials} color={colorFor(p.id, people)} />
              <span className="display text-[22px]">{p.displayName}</span>
            </Link>
          ))}
        </div>
      </main>
    );
  }

  const [days, goals, gigs, events, gigPts, goalPts, moods, draft, read, schoolAll] = await dataP;
  const hw = await homeworkP.catch(() => null);
  const kids = people.filter((p) => p.role !== "parent" && p.role !== "kitchen");
  const color = (p: Person) => colorFor(p.id, people);
  const byId = (id: string | null) => people.find((p) => p.id === id);
  const dark = (await cookies()).get("wos-theme")?.value === "dark";
  const { weekday, date } = longDate();

  // Needs attention: everything waiting on a parent today, one action each.
  type Item = { key: string; who: Person | null; title: string; sub: string; action?: React.ReactNode; below?: React.ReactNode; anchor?: string };
  const items: Item[] = [];
  const btn = "flex-none rounded-btn px-3.5 py-2.5 text-[14px] font-bold";

  for (const g of gigs.filter((x) => x.status === "done")) {
    const kid = byId(g.claimedBy) ?? null;
    const pts = gigPts.get(g.id);
    items.push({
      key: `gig-${g.id}`,
      anchor: items.some((i) => i.anchor === "payday") ? undefined : "payday",
      who: kid,
      title: g.title,
      sub: `${kid?.displayName ?? "Someone"} · gig ready to pay${pts && g.payCents ? ` · +${pts} pts` : ""}`,
      action: (
        <form action={payGig.bind(null, g.id)}>
          <SubmitButton pending="…" className={`${btn} bg-inv text-oninv`}>{g.payCents ? `Paid ${dollars(g.payCents)}` : `Give ${pts ?? 0} pts`}</SubmitButton>
        </form>
      ),
    });
  }

  for (const k of kids) {
    const g = goals.find((x) => x.personId === k.id && x.targetPoints);
    if (g && (goalPts.get(g.id) ?? 0) >= g.targetPoints!)
      items.push({
        key: `goal-${g.id}`,
        who: k,
        title: `${k.displayName} hit the goal`,
        sub: g.reward ?? g.title,
        action: (
          <form action={goalReached.bind(null, g.id)}>
            <SubmitButton pending="…" className={`${btn} bg-volt text-onvolt`}>Reward given</SubmitButton>
          </form>
        ),
      });
  }

  for (const b of read?.books.filter((x) => x.status === "finished") ?? []) {
    const kid = byId(b.personId) ?? null;
    items.push({
      key: `book-${b.id}`,
      who: kid,
      title: `${kid?.displayName ?? "Someone"} finished a book`,
      sub: b.title,
      below: <BookYes bookId={b.id} title={b.title} pages={b.pages} />,
    });
  }
  for (const m of read?.progress.owed ?? [])
    items.push({ key: `tower-${m.at}`, who: null, title: m.reward, sub: `The family read ${m.at.toLocaleString("en-US")} pages`, action: <RewardGiven at={m.at} given={false} /> });

  if (hw?.ready && (isSchoolDay() || hw.items.some((i) => i.onDate === hw.today))) {
    for (const k of kids.filter(hasHomework)) {
      const day = hw.days.find((d) => d.personId === k.id && d.onDate === hw.today);
      if (day?.checkedBy || !homeworkDone(k.id, hw.items, hw.days, hw.today)) continue;
      items.push({
        key: `hw-${k.id}`,
        anchor: items.some((i) => i.anchor === "homework") ? undefined : "homework",
        who: k,
        title: "Homework to check",
        sub: day?.noHomework ? `${k.displayName} says none today` : `${k.displayName} finished it`,
        action: (
          <form action={checkHomework.bind(null, k.id, true)}>
            <SubmitButton pending="…" className={`${btn} bg-soft`}>Checked it</SubmitButton>
          </form>
        ),
      });
    }
  }

  for (const k of kids) {
    if (moodTrend(moods, k.id).dip)
      items.push({ key: `mood-${k.id}`, who: k, title: "Time with " + k.displayName, sub: "Lower than usual for two weeks. Some one-on-one time could help." });
  }

  const crew = days.filter((d) => d.person.role !== "parent" && (d.hasJobs || d.total > 0));
  const jobsDone = crew.reduce((n, d) => n + d.done, 0);
  const jobsTotal = crew.reduce((n, d) => n + d.total, 0);

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1180px] flex-col gap-4 px-4 pb-12 pt-[max(20px,env(safe-area-inset-top))] md:px-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="display text-[34px]">Hey, {parent.displayName}</h1>
          <p className="text-[15px] text-muted">{weekday}, {date}</p>
        </div>
        <div className="flex gap-2">
          <form action={setTheme.bind(null, dark ? "light" : "dark")}>
            <button className="grid h-11 w-11 place-items-center rounded-btn border border-line bg-card" aria-label={dark ? "Light mode" : "Dark mode"}>
              {dark ? <Sun size={19} /> : <Moon size={19} />}
            </button>
          </form>
          {!me && (
            <form action={doneForNow}>
              <button className="h-11 rounded-btn bg-inv px-4 text-[14px] font-bold text-oninv">Lock</button>
            </form>
          )}
        </div>
      </header>

      {me && <EnablePush />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="p-[18px]">
            <div className="flex items-center gap-2.5">
              <h2 className="display text-[22px]">Needs attention</h2>
              {items.length > 0 && <span className="grid h-7 min-w-7 place-items-center rounded-full bg-volt px-2 text-[14px] font-extrabold text-onvolt">{items.length}</span>}
            </div>
            {items.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <Puck icon={ListChecks} tone={TONE.green} size={52} />
                <h3 className="display mt-1 text-[19px]">All caught up</h3>
                <p className="max-w-[30ch] text-[14px] text-muted">Finished gigs, homework to check and goals reached show up here.</p>
              </div>
            ) : (
              <ul className="mt-1">
                {items.map((i) => (
                  <li key={i.key} id={i.anchor} className="border-t border-line py-3.5 first:border-0">
                    <div className="flex items-center gap-3">
                    {i.who ? <Avatar initials={i.who.initials} size={42} color={color(i.who)} /> : <Puck icon={HeartHandshake} tone={TONE.violet} size={42} />}
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-bold">{i.title}</p>
                      <p className="text-[14px] text-muted">{i.sub}</p>
                    </div>
                    {i.action}
                    </div>
                    {i.below}
                  </li>
                ))}
              </ul>
            )}
            {items.some((i) => i.key.startsWith("gig-")) && (
              <p className="mt-2 rounded-btn bg-soft px-3 py-2.5 text-[13px] text-muted">Send any $ on Apple Cash, then tap Paid. It adds to what they&apos;ve earned.</p>
            )}
          </Card>

          <WellbeingCard kids={kids} moods={moods} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <InkCard className="p-[18px]">
            <div className="flex items-baseline justify-between">
              <h2 className="display text-[22px]">Family progress</h2>
              <b className="text-[17px] text-volt">{jobsDone}/{jobsTotal}</b>
            </div>
            <ul className="mt-1">
              {crew.map(({ person, done, total }) => {
                const g = goals.find((x) => x.personId === person.id && x.targetPoints);
                const pts = g ? Math.min(goalPts.get(g.id) ?? 0, g.targetPoints!) : null;
                return (
                  <li key={person.id}>
                    <Link href={`/me/${person.slug}`} className="flex items-center gap-3 pt-4">
                      <Avatar initials={person.initials} size={40} color={color(person)} done={done === total} />
                      <span className="min-w-0 flex-1">
                        <span className="mb-1.5 flex items-baseline justify-between gap-2">
                          <span className="font-bold">{person.displayName}</span>
                          <span className="text-[13px] text-[#c5d3ce]">
                            {done === total ? "All done" : `${done} of ${total}`}
                            {g && pts !== null ? ` · ${pts}/${g.targetPoints} pts` : ""}
                          </span>
                        </span>
                        <Segments done={done} total={total} color={color(person)} track="rgba(255,255,255,0.14)" />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </InkCard>

          {kids.map((k) => {
            const s = schoolAll?.get(k.id);
            return s && (
              <Shortcut key={k.id} href={`/school/${k.slug}`} icon={GraduationCap} tone={TONE.green} wrap title="School" sub={`${k.displayName}: ${s.missing} missing${s.lowest ? `, lowest grade ${s.lowest.courseName} ${gradeText(s.lowest)}` : ""}`} />
            );
          })}
          <Shortcut
            href="/calendar"
            icon={CalendarDays}
            tone={TONE.blue}
            title="Family calendar"
            sub={events.length ? `${events.length} event${events.length === 1 ? "" : "s"} in the next two weeks` : "Nothing in the next two weeks"}
          />
          <Shortcut href="/parents/training" icon={Timer} tone={TONE.violet} title="Kids' workouts" sub="Edit, add, remove, and see how it's going" />
          <Shortcut
            href="/parents/jobs"
            icon={ClipboardList}
            tone={TONE.amber}
            title="Daily jobs"
            sub="Add, edit, set days, bring back"
          />
          <Shortcut href="/draft" icon={Shuffle} tone={TONE.coral} title="Draft day" sub={draftDue(draft) ? (draft.lastOn ? "Time to trade house jobs" : "Hand out the house jobs together") : draft.nextOn ? `Next one ${longDate(new Date(`${draft.nextOn}T18:00:00Z`)).date}` : "Trade house jobs any time"} />
          <Shortcut href="/parents/manage" icon={SlidersHorizontal} tone={TONE.teal} title="Manage" sub="Goals, gigs, gig money, family goal" />
        </div>
      </div>
    </main>
  );
}
