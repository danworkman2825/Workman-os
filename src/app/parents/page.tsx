import Link from "next/link";
import { addResponsibility, doneForNow, removeResponsibility, setTheme } from "@/app/actions";
import { EnablePush } from "@/components/enable-push";
import { Avatar, PillarTag } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { getDays } from "@/lib/board";
import { store } from "@/lib/store";
import { PART_LABEL, PILLAR_LABEL, PILLARS } from "@/lib/types";
import { cookies } from "next/headers";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function Parents() {
  const people = await store.people();
  const parent = await currentParent();

  const me = await store.me();
  if (!parent && me) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
        <Link href="/" className="eyebrow">← Board</Link>
        <h1 className="display text-[40px]">Parents</h1>
        <p className="text-base font-medium text-muted">Edit jobs from Workman on your phone, signed in as Dad or Mom.</p>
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
          {people
            .filter((p) => p.role === "parent")
            .map((p) => (
              <Link key={p.id} href={`/who/${p.slug}`} className="flex flex-col items-center gap-3 rounded-card border border-line bg-card p-5">
                <Avatar initials={p.initials} />
                <span className="display text-[22px]">{p.displayName}</span>
              </Link>
            ))}
        </div>
      </main>
    );
  }

  const days = (await getDays()).filter((d) => d.person.role !== "parent");
  const dark = (await cookies()).get("wos-theme")?.value === "dark";

  return (
    <main className="mx-auto flex min-h-dvh max-w-[900px] flex-col gap-5 px-5 pb-10 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-end justify-between">
        <div>
          <Link href="/" className="eyebrow">← Board</Link>
          <h1 className="display mt-2 text-[40px]">Responsibilities</h1>
          <p className="mt-1 text-sm font-medium text-muted">Every job is tagged to a pillar. Editing as {parent.displayName}.</p>
        </div>
        <div className="flex gap-2">
          <form action={setTheme.bind(null, dark ? "light" : "dark")}>
            <button className="rounded-btn border border-line bg-card px-3 py-2 text-xs font-bold uppercase tracking-wide">
              {dark ? "Light" : "Dark"} mode
            </button>
          </form>
          <form action={doneForNow}>
            <button className="rounded-btn bg-inv px-3 py-2 text-xs font-bold uppercase tracking-wide text-oninv">Lock</button>
          </form>
        </div>
      </header>

      {me && <EnablePush />}

      <form action={addResponsibility} className="grid gap-2 rounded-card border border-line bg-card p-4 md:grid-cols-[1fr_2fr_1fr_1fr_1fr_auto]">
        <select name="personId" className="rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" aria-label="Who">
          {days.map((d) => (
            <option key={d.person.id} value={d.person.id}>{d.person.displayName}</option>
          ))}
        </select>
        <input name="title" required placeholder="New responsibility" className="rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" />
        <select name="pillar" className="rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" aria-label="Pillar">
          {PILLARS.map((p) => (
            <option key={p} value={p}>{PILLAR_LABEL[p]}</option>
          ))}
        </select>
        <select name="part" className="rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" aria-label="When">
          {(["morning", "afternoon", "evening", "weekly"] as const).map((p) => (
            <option key={p} value={p}>{PART_LABEL[p]}</option>
          ))}
        </select>
        <select name="weekday" className="rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" aria-label="Day for weekly jobs">
          <option value="">Any day</option>
          {DAYS.map((d, i) => (
            <option key={d} value={i}>{d}</option>
          ))}
        </select>
        <button className="rounded-btn bg-volt px-4 py-2.5 text-sm font-black uppercase italic text-onvolt">Add</button>
      </form>

      {days.map((d) => (
        <section key={d.person.id} className="rounded-card border border-line bg-card p-4">
          <div className="mb-2 flex items-center gap-3">
            <Avatar initials={d.person.initials} size={36} />
            <h2 className="display text-[22px]">{d.person.displayName}</h2>
            <span className="eyebrow ml-auto">{d.items.length} jobs</span>
          </div>
          <ul>
            {d.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-0">
                <span className="w-24 flex-none text-xs font-bold uppercase tracking-wide text-muted">
                  {i.part === "weekly" && i.weekday != null ? DAYS[i.weekday] : PART_LABEL[i.part]}
                </span>
                <span className="flex-1 text-sm font-semibold">{i.title}</span>
                <PillarTag pillar={i.pillar} />
                <form action={removeResponsibility.bind(null, i.id)}>
                  <button className="rounded-btn px-2 py-1 text-xs font-bold uppercase text-muted hover:text-ink" aria-label={`Remove ${i.title}`}>
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
