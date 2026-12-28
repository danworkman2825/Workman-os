import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, InkCard } from "@/components/ui";
import { colorFor, inkOn } from "@/lib/calendar/colors";
import { calendar } from "@/lib/calendar/data";
import { expandLocal } from "@/lib/calendar/ics";
import { addDays, dayLabel, denverDay, nowMs, timeLabel } from "@/lib/calendar/time";
import { GRANDPARENTS } from "@/lib/calendar/types";
import { hourNow, weekdayIndex } from "@/lib/dates";
import { PART_LABEL, type Part } from "@/lib/types";

export const metadata: Metadata = { title: "Workman sitter page", robots: { index: false, follow: false } };

/** For the grandparents: no sign-in, just today's plan and each kid's routine. */
export default async function Sitter({ params }: PageProps<"/sitter/[token]">) {
  const { token } = await params;
  const [info, rows] = await Promise.all([calendar.sitter(token), calendar.feed(token)]);
  if (!info || !rows) notFound();

  const today = denverDay(new Date());
  const from = new Date(nowMs() - 2 * 3600000);
  const to = new Date(Date.parse(`${addDays(today, 2)}T07:00:00Z`));
  const events = rows.flatMap((r) => {
    if (r.rrule) {
      return expandLocal({ id: r.id, title: r.title, start: r.starts_at, end: r.ends_at, allDay: r.all_day, rrule: r.rrule, exdates: r.exdates, people: r.people }, from, to)
        .map((o) => ({ ...r, starts_at: o.starts_at, ends_at: o.ends_at, key: r.id + o.recurrence_id }));
    }
    const end = r.ends_at ? Date.parse(r.ends_at) : Date.parse(r.starts_at) + 3600000;
    return end > from.getTime() && Date.parse(r.starts_at) < to.getTime() ? [{ ...r, key: r.id + r.recurrence_id }] : [];
  }).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  const slugged = info.people.map((p) => ({ id: p.id, slug: p.name.toLowerCase() }));
  const kids = info.people.filter((p) => p.role !== "parent" && p.role !== "guest");
  const wd = weekdayIndex();
  const evening = hourNow() >= 12;
  const parts: Part[] = evening ? ["afternoon", "evening", "morning"] : ["morning", "afternoon", "evening"];
  const names = (ids: string[]) => ids.map((x) => (x === GRANDPARENTS || x === "grandparents" ? "Grandparents" : info.people.find((p) => p.id === x)?.name ?? x)).join(", ");

  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-12 pt-[max(28px,env(safe-area-inset-top))]">
      <header>
        <p className="eyebrow">Workman house · for the sitter</p>
        <h1 className="display mt-2 text-[40px]">Thanks for coming</h1>
        <p className="mt-1 text-sm font-semibold text-muted">{dayLabel(today, { weekday: "long", month: "long", day: "numeric" })}</p>
      </header>

      <InkCard className="p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">The plan</p>
        {events.length === 0 ? (
          <p className="mt-2 text-sm text-[#c5d3ce]">Nothing on the family calendar today or tomorrow.</p>
        ) : (
          <ul className="mt-1">
            {events.map((e, i) => {
              const d = denverDay(e.starts_at);
              const showDay = i === 0 || denverDay(events[i - 1].starts_at) !== d;
              return (
                <li key={e.key}>
                  {showDay && <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-volt">{d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : dayLabel(d)}</p>}
                  <div className="flex gap-3.5 border-t border-white/10 py-2.5 first:border-0">
                    <span className="w-[64px] flex-none text-sm font-extrabold">{e.all_day ? "All day" : timeLabel(e.starts_at)}</span>
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold">{e.title}</p>
                      <p className="text-xs text-[#c5d3ce]">{[e.location, e.people.length ? names(e.people) : null].filter(Boolean).join(" · ")}</p>
                      {e.detail && <p className="mt-0.5 text-xs text-[#c5d3ce]">{e.detail}</p>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </InkCard>

      <h2 className="display mt-2 text-[24px]">Routines</h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {kids.map((k) => {
          const mine = info.routines.filter((r) => r.person_id === k.id && (!r.days || r.days.includes(evening && r.part === "morning" ? (wd + 1) % 7 : wd)));
          const groups = parts.map((part) => ({ part, items: mine.filter((r) => r.part === part) })).filter((g) => g.items.length);
          if (!groups.length) return null;
          return (
            <Card key={k.id} className="px-[18px] py-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full text-[15px] font-black " style={{ background: colorFor(k.id, slugged), color: inkOn(colorFor(k.id, slugged)) }}>{k.initials}</span>
                <p className="display text-[22px]">{k.name}</p>
              </div>
              {groups.map((g) => (
                <div key={g.part} className="mt-3">
                  <p className="eyebrow">{evening && g.part === "morning" ? "Tomorrow morning" : PART_LABEL[g.part]}</p>
                  <ul className="mt-1">
                    {g.items.map((r) => (
                      <li key={r.title} className="flex items-center gap-2.5 border-t border-line py-2 text-[15px] font-semibold first:border-0">
                        <span className="h-4 w-4 flex-none rounded-[5px] border-2 border-ink" aria-hidden />
                        {r.title}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Card>
          );
        })}
      </div>
      <p className="text-center text-xs text-muted">Questions? Text Dad or Mom.</p>
    </main>
  );
}
