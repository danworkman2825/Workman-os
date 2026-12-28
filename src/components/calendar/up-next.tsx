import Link from "next/link";
import { cache } from "react";
import { Card } from "@/components/ui";
import { calendar } from "@/lib/calendar/data";
import { addDays, denverDay } from "@/lib/calendar/time";
import { longDate } from "@/lib/dates";
import { store } from "@/lib/store";
import { EventRow } from "./event-row";
import { CalendarPulse } from "./pulse";

/** The card's data, once per request. Pages call it early (without awaiting) so it loads alongside their own data. */
export const upNextData = cache(async () => {
  const now = new Date();
  const [events, people, sources] = await Promise.all([
    calendar.events(new Date(now.getTime() - 30 * 60000).toISOString(), new Date(now.getTime() + 36 * 3600000).toISOString()),
    store.people(),
    calendar.sources().catch(() => []),
  ]);
  return { now, events, people, sources };
});

/** Under the family progress card on the kitchen board: today's plan, with tomorrow beside it (below it on phones), from every synced calendar. */
export async function TodayCalendar() {
  const { now, events, people, sources } = await upNextData();
  const today = denverDay(now);
  const tomorrow = addDays(today, 1);
  const { weekday, date } = longDate(now);
  const live = events.filter((e) => !e.end || Date.parse(e.end) > now.getTime());
  const dayOf = (e: (typeof live)[number]) => (e.start < now.toISOString() ? today : denverDay(e.start));
  const todays = live.filter((e) => dayOf(e) === today);
  const next = live.filter((e) => dayOf(e) === tomorrow);

  const list = (rows: typeof live, max: number, empty: string) => (
    <>
      {rows.length === 0 && <p className="py-3 text-[15px] text-muted">{empty}</p>}
      {rows.slice(0, max).map((e, i) => (
        <EventRow key={e.id} e={e} people={people} sources={sources} first={i === 0} compact />
      ))}
      {rows.length > max && <Link href="/calendar" className="block border-t border-line py-3 text-[14px] font-bold text-muted">{rows.length - max} more →</Link>}
    </>
  );

  return (
    <Card className="px-[18px] pb-2 pt-4 md:px-6 md:pb-3 md:pt-5">
      <CalendarPulse />
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-[26px] md:text-[32px]">{weekday}, {date}</h2>
        <Link href="/calendar" className="flex-none text-[14px] font-bold text-muted">Full calendar →</Link>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2 md:grid-cols-2">
        <section className="min-w-0">
          <h3 className="eyebrow">Today</h3>
          {list(todays, 6, "Nothing else on the calendar today.")}
        </section>
        <section className="min-w-0 md:border-l md:border-line md:pl-8">
          <h3 className="eyebrow">Tomorrow</h3>
          {list(next, 4, "Nothing planned yet.")}
        </section>
      </div>
    </Card>
  );
}
