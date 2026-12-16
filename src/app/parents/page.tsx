import Link from "next/link";
import { addGig, addToGoal, doneForNow, payGig, removeGig, saveGoal, setTheme, setWeeklyNote } from "@/app/actions";
import { EnablePush } from "@/components/enable-push";
import { prizes } from "@/lib/prizes";
import { loadPrizesCard, PinsCard, PrizesCard } from "./prizes-card";
import { HomeworkParents, loadHomeworkParents } from "./homework-card";
import { ReadingParents } from "./reading-card";
import { loadReading } from "@/lib/reading";
import { Avatar, Card, InkCard, VoltBar } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { getDays } from "@/lib/board";
import { hoursFromNow, weekStartISO } from "@/lib/dates";
import { family } from "@/lib/family";
import { store } from "@/lib/store";
import { dollars, PILLAR_LABEL, PILLARS } from "@/lib/types";
import { cookies } from "next/headers";

const field = "rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold min-w-0";
const volt = "rounded-btn bg-volt px-4 py-2.5 text-sm font-black uppercase italic text-onvolt";

export default async function Parents() {
  // Start the editor's data with the sign-in check (one round trip, not two). Row security still
  // limits what comes back, and nothing renders until the check passes.
  const dataP = Promise.all([
    getDays(),
    family.goals(),
    family.gigs(),
    family.balances(),
    family.events(hoursFromNow(-1), hoursFromNow(14 * 24)),
    family.weeklyNote(weekStartISO()),
    prizes.gigPoints(),
  ]);
  const prizesP = loadPrizesCard();
  const homeworkP = loadHomeworkParents();
  const readingP = loadReading();
  homeworkP.catch(() => {});
  readingP.catch(() => {});
  dataP.catch(() => {});
  prizesP.catch(() => {}); // the kitchen screens below return early without reading it
  const [people, parent, me] = await Promise.all([store.people(), currentParent(), store.me()]);

  if (!parent && me) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
        <Link href="/" className="eyebrow">← Board</Link>
        <h1 className="display text-[40px]">Parents</h1>
        <p className="text-base font-medium text-muted">Payday, gigs, goals and the calendar live on Workman on your phone, signed in as Dad or Mom.</p>
      </main>
    );
  }
  if (!parent) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
        <Link href="/" className="eyebrow">← Board</Link>
        <h1 className="display text-[40px]">Parents</h1>
        <p className="text-sm font-medium text-muted">Who&apos;s editing?</p>
        <div className="grid grid-cols-2 gap-3">
          {people.filter((p) => p.role === "parent").map((p) => (
            <Link key={p.id} href={`/who/${p.slug}`} className="flex flex-col items-center gap-3 rounded-card border border-line bg-card p-5">
              <Avatar initials={p.initials} />
              <span className="display text-[22px]">{p.displayName}</span>
            </Link>
          ))}
        </div>
      </main>
    );
  }

  const [days, goals, gigs, balances, events, note, gigPts] = await dataP;
  const kids = people.filter((p) => p.role !== "parent");
  const name = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? "Anyone";
  const familyGoal = goals.find((g) => g.personId === null);
  const payday = gigs.filter((g) => g.status === "done");
  const active = gigs.filter((g) => g.status === "open" || g.status === "claimed");
  const dark = (await cookies()).get("wos-theme")?.value === "dark";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between gap-3">
        <div>
          <Link href="/" className="eyebrow">← Board</Link>
          <h1 className="display mt-2 text-[36px]">Hey {parent.displayName}</h1>
        </div>
        <div className="flex gap-2">
          <form action={setTheme.bind(null, dark ? "light" : "dark")}>
            <button className="rounded-btn border border-line bg-card px-3 py-2 text-xs font-bold uppercase tracking-wide">{dark ? "Light" : "Dark"}</button>
          </form>
          {!me && (
            <form action={doneForNow}>
              <button className="rounded-btn bg-inv px-3 py-2 text-xs font-bold uppercase tracking-wide text-oninv">Lock</button>
            </form>
          )}
        </div>
      </header>

      {me && <EnablePush />}

      {/* Payday */}
      <InkCard className="p-5" >
        <div id="payday" className="flex items-baseline justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">Payday</p>
          <p className="text-xs text-[#D6D7D9]">10% tithing · 50% save · 40% spend</p>
        </div>
        {payday.length === 0 ? (
          <p className="mt-2 text-sm text-[#D6D7D9]">Nothing waiting. Finished gigs show up here to check and pay.</p>
        ) : (
          <ul className="mt-2">
            {payday.map((g) => (
              <li key={g.id} className="flex items-center gap-3 border-t border-white/10 py-3 first:border-0">
                <span className="display w-16 text-[24px]">{g.payCents ? dollars(g.payCents) : `${gigPts.get(g.id) ?? 0}pt`}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-extrabold">{g.title}</p>
                  <p className="text-xs text-[#D6D7D9]">{name(g.claimedBy)} says it&apos;s done{g.payCents && gigPts.get(g.id) ? ` · +${gigPts.get(g.id)} pts` : ""}{g.goalId && familyGoal?.id === g.goalId ? ` · pays into ${familyGoal.title}` : ""}</p>
                </div>
                <form action={payGig.bind(null, g.id)}>
                  <button className={volt}>Pay</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </InkCard>

      <HomeworkParents people={people} data={homeworkP} />

      <ReadingParents people={people} parent={parent} data={readingP} />

      {/* Money */}
      <Card className="p-4">
        <p className="eyebrow mb-2">Money</p>
        <div className="grid grid-cols-[1fr_repeat(3,minmax(0,72px))] gap-x-3 gap-y-2 text-sm">
          <span />
          <span className="text-right text-[11px] font-bold uppercase text-muted">Spend</span>
          <span className="text-right text-[11px] font-bold uppercase text-muted">Save</span>
          <span className="text-right text-[11px] font-bold uppercase text-muted">Tithing</span>
          {kids.map((k) => {
            const m = balances.get(k.id) ?? { spend: 0, save: 0, tithing: 0 };
            return [
              <span key={k.id} className="font-bold">{k.displayName}</span>,
              <span key={k.id + "s"} className="text-right font-semibold">{dollars(m.spend)}</span>,
              <span key={k.id + "v"} className="text-right font-semibold">{dollars(m.save)}</span>,
              <span key={k.id + "t"} className="text-right font-semibold">{dollars(m.tithing)}</span>,
            ];
          })}
        </div>
      </Card>

      {/* Gigs */}
      <Card className="p-4">
        <p className="eyebrow">Gigs</p>
        <ul className="mt-1">
          {active.map((g) => (
            <li key={g.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0">
              <span className="w-14 font-extrabold">{g.payCents ? dollars(g.payCents) : `${gigPts.get(g.id) ?? 0} pts`}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{g.title}</p>
                <p className="text-xs text-muted">
                  {g.status === "claimed" ? `${name(g.claimedBy)} is on it` : g.forPerson ? `For ${name(g.forPerson)}` : "Open to anyone"}
                  {g.goalId && familyGoal?.id === g.goalId ? ` · pays into ${familyGoal.title}` : ""}
                  {g.dueLabel ? ` · ${g.dueLabel}` : ""}
                  {g.payCents && gigPts.get(g.id) ? ` · +${gigPts.get(g.id)} pts` : ""}
                </p>
              </div>
              <form action={removeGig.bind(null, g.id)}>
                <button className="text-xs font-bold uppercase text-muted" aria-label={`Remove ${g.title}`}>Remove</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addGig} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 md:grid-cols-6">
          <input name="title" required placeholder="New gig" className={`${field} col-span-2 md:col-span-2`} />
          <input name="pay" inputMode="decimal" placeholder="$ pay" className={field} />
          <input name="points" inputMode="numeric" placeholder="Points" className={field} />
          <select name="forPerson" className={field} aria-label="Who">
            <option value="">Anyone</option>
            {kids.filter((k) => k.role !== "kitchen").map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
          </select>
          <select name="pillar" className={field} aria-label="Pillar" defaultValue="legacy">
            {PILLARS.map((p) => <option key={p} value={p}>{PILLAR_LABEL[p]}</option>)}
          </select>
          <input name="due" placeholder="When" className={field} />
          {familyGoal && (
            <label className="col-span-2 flex items-center gap-2 text-sm font-semibold md:col-span-4">
              <input type="checkbox" name="goalId" value={familyGoal.id} className="h-4 w-4" /> Pays into {familyGoal.title} instead
            </label>
          )}
          <button className={`${volt} col-span-2`}>Add gig</button>
        </form>
      </Card>

      <PrizesCard people={people} data={prizesP} />
      <PinsCard people={people} />

      {/* Family goal */}
      <Card className="p-4">
        <p className="eyebrow">Family goal</p>
        {familyGoal && familyGoal.targetCents ? (
          <div className="mt-2">
            <div className="flex items-baseline justify-between">
              <p className="display text-[24px]">{familyGoal.title}</p>
              <p className="font-extrabold">{dollars(familyGoal.savedCents)} <span className="text-muted">of {dollars(familyGoal.targetCents)}</span></p>
            </div>
            <div className="mt-2"><VoltBar pct={(familyGoal.savedCents / familyGoal.targetCents) * 100} dark={false} /></div>
            <form action={addToGoal} className="mt-3 flex gap-2">
              <input type="hidden" name="id" value={familyGoal.id} />
              <input name="amount" inputMode="decimal" placeholder="$ add" className={`${field} w-28`} />
              <button className="rounded-btn border border-line px-4 text-sm font-bold uppercase">Add money</button>
            </form>
          </div>
        ) : null}
        <form action={saveGoal} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
          {familyGoal && <input type="hidden" name="id" value={familyGoal.id} />}
          <input name="title" required defaultValue={familyGoal?.title} placeholder="Goal, like Spring break" className={`${field} col-span-2`} />
          <input name="detail" defaultValue={familyGoal?.detail ?? ""} placeholder="One line about it" className={`${field} col-span-2`} />
          <input name="target" inputMode="decimal" defaultValue={familyGoal?.targetCents ? familyGoal.targetCents / 100 : ""} placeholder="$ target" className={field} />
          <input type="hidden" name="pillar" value="legacy" />
          <button className={volt}>{familyGoal ? "Save" : "Set goal"}</button>
        </form>
      </Card>

      {/* Kids' goals */}
      <Card className="p-4">
        <p className="eyebrow">Kids&apos; goals</p>
        <ul className="mt-1">
          {goals.filter((g) => g.personId).map((g) => (
            <li key={g.id} className="flex items-center justify-between border-t border-line py-2.5 text-sm first:border-0">
              <span><b>{name(g.personId)}</b> · {g.title}{g.pillar ? ` · ${PILLAR_LABEL[g.pillar]}` : ""}</span>
              {g.targetCents ? <span className="font-bold">{dollars(g.savedCents)} of {dollars(g.targetCents)}</span> : null}
            </li>
          ))}
        </ul>
        <form action={saveGoal} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 md:grid-cols-5">
          <select name="personId" className={field} aria-label="Who">
            {kids.map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
          </select>
          <input name="title" required placeholder="Goal, like Juggle 50" className={`${field} md:col-span-2`} />
          <select name="pillar" className={field} aria-label="Pillar">
            {PILLARS.map((p) => <option key={p} value={p}>{PILLAR_LABEL[p]}</option>)}
          </select>
          <input name="target" inputMode="decimal" placeholder="$ target (optional)" className={field} />
          <button className={`${volt} col-span-2 md:col-span-5`}>Add goal</button>
        </form>
      </Card>

      {/* Calendar lives on its own screen now, synced with Apple Calendar */}
      <Link href="/calendar" className="flex items-center justify-between rounded-card border border-line bg-card p-4">
        <span>
          <span className="eyebrow block">Calendar</span>
          <span className="mt-1 block text-sm font-extrabold">
            {events.length ? `${events.length} event${events.length === 1 ? "" : "s"} in the next two weeks` : "Nothing in the next two weeks"}
          </span>
          <span className="block text-xs text-muted">Add, edit and sync with Apple Calendar</span>
        </span>
        <span className="display text-[22px]">→</span>
      </Link>

      {/* Come, Follow Me */}
      <Card className="p-4">
        <p className="eyebrow">Come, Follow Me this week</p>
        <form action={setWeeklyNote} className="mt-2 flex flex-col gap-2">
          <input name="heading" required defaultValue={note?.heading} placeholder="The verse or theme" className={field} />
          <textarea name="body" defaultValue={note?.body ?? ""} placeholder="What we'll do with it tonight" rows={2} className={field} />
          <button className={`${volt} self-start`}>Save</button>
        </form>
      </Card>

      <Link href="/parents/training" className="rounded-card border border-line bg-card p-4 text-sm font-extrabold">
        Kids&apos; training → <span className="font-medium text-muted">plans, sessions, effort and records</span>
      </Link>

      <Link href="/parents/jobs" className="rounded-card border border-line bg-card p-4 text-sm font-extrabold">
        Jobs and pillars → <span className="font-medium text-muted">{days.reduce((n, d) => n + d.items.length, 0)} jobs across {days.filter((d) => d.items.length).length} kids</span>
      </Link>
    </main>
  );
}
