import Link from "next/link";
import { Avatar, Ring, Wordmark } from "@/components/ui";
import { currentPart, getDays } from "@/lib/board";
import { longDate } from "@/lib/dates";
import { isDemo } from "@/lib/store";
import { PART_LABEL } from "@/lib/types";

const MOOD_WORD = { rough: "Rough", meh: "Meh", okay: "Okay", good: "Good", great: "Great" } as const;

export default async function KitchenBoard() {
  const days = (await getDays()).filter((d) => d.total > 0);
  const part = currentPart();
  const { weekday, date } = longDate();
  const familyDone = days.reduce((s, d) => s + d.done, 0);
  const familyTotal = days.reduce((s, d) => s + d.total, 0);
  const weekly = days.flatMap((d) => d.items.filter((i) => i.part === "weekly").map((i) => ({ ...i, who: d.person })));

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1180px] flex-col gap-5 px-5 pb-8 pt-[max(20px,env(safe-area-inset-top))] md:px-8">
      <header className="flex items-end justify-between">
        <div>
          <p className="eyebrow">{weekday}</p>
          <h1 className="display text-[44px] md:text-[56px]">{date}</h1>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Wordmark />
          {isDemo && <span className="eyebrow">Demo data</span>}
        </div>
      </header>

      <section className="flex items-center justify-between gap-6 rounded-card bg-inv p-6 text-oninv">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] opacity-70">Team Workman · {PART_LABEL[part]}</p>
          <p className="display mt-2 text-[34px] md:text-[42px]">
            {familyDone} of {familyTotal} done
          </p>
          <p className="mt-2 text-sm font-medium opacity-80">Kind leadership. Not rage.</p>
        </div>
        <div className="text-right">
          <p className="display text-[54px] leading-none">{familyTotal ? Math.round((familyDone / familyTotal) * 100) : 0}%</p>
        </div>
      </section>

      <section aria-label="Who's here" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {days.map(({ person, items, done, total, mood }) => {
          const next = items.find((i) => !i.done && i.part === part) ?? items.find((i) => !i.done && i.part !== "weekly");
          const closed = done === total;
          return (
            <Link
              key={person.id}
              href={`/who/${person.slug}`}
              className="flex flex-col gap-4 rounded-card border border-line bg-card p-5 transition active:scale-[0.98]"
            >
              <div className="flex items-center justify-between">
                <Avatar initials={person.initials} done={closed} />
                <div className="relative grid place-items-center">
                  <Ring done={done} total={total} />
                  <span className="absolute text-sm font-extrabold">
                    {done}/{total}
                  </span>
                </div>
              </div>
              <div>
                <p className="display text-[26px]">{person.displayName}</p>
                <p className="mt-1 line-clamp-1 text-sm font-medium text-muted">
                  {closed ? "All done today" : next ? `Next: ${next.title}` : "Nothing left"}
                </p>
              </div>
              <p className="eyebrow">{mood ? `Feeling ${MOOD_WORD[mood].toLowerCase()}` : "Tap to check in"}</p>
            </Link>
          );
        })}
      </section>

      {weekly.length > 0 && (
        <section className="rounded-card border border-line bg-card p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="display text-[22px]">This week</h2>
            <p className="eyebrow">
              {weekly.filter((w) => w.done).length} of {weekly.length} done
            </p>
          </div>
          <ul className="grid gap-2 md:grid-cols-2">
            {weekly.map((w) => (
              <li key={w.id} className="flex items-center gap-3 rounded-btn bg-canvas px-3 py-2.5">
                <Avatar initials={w.who.initials} size={28} done={w.done} />
                <span className={`text-sm font-semibold ${w.done ? "text-muted line-through" : ""}`}>{w.title}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-auto flex items-center justify-between pt-2">
        <Link href="/parents" className="eyebrow underline-offset-4 hover:underline">
          Parents
        </Link>
        <p className="eyebrow">Tap your card to start</p>
      </footer>
    </main>
  );
}
