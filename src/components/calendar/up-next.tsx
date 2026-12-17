import Link from "next/link";
import { cache } from "react";
import { Card } from "@/components/ui";
import { calendar } from "@/lib/calendar/data";
import { addDays, dayLabel, denverDay } from "@/lib/calendar/time";
import { store } from "@/lib/store";
import { EventRow } from "./event-row";
import { CalendarPulse } from "./pulse";

/** Kitchen board card: what's happening today and tomorrow, from every synced calendar. */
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

export async function UpNext() {
  const { now, events, people, sources } = await upNextData();
  const today = denverDay(now);
  const live = events.filter((e) => !e.end || Date.parse(e.end) > now.getTime()).slice(0, 6);
  const dayOf = (e: (typeof live)[number]) => (e.allDay ? (e.start < now.toISOString() ? today : denverDay(e.start)) : denverDay(e.start));
  return (
    <Card className="px-[18px] py-4">
      <CalendarPulse />
      <div className="flex items-baseline justify-between">
        <h2 className="display text-[22px]">Up next</h2>
        <Link href="/calendar" className="text-[14px] font-bold text-muted">Full calendar →</Link>
      </div>
      {live.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nothing on the calendar today or tomorrow.</p>
      ) : (
        <div className="mt-1">
          {live.map((e, i) => {
            const d = dayOf(e);
            const prev = i === 0 ? today : dayOf(live[i - 1]);
            const header = d !== prev ? (d === addDays(today, 1) ? "Tomorrow" : dayLabel(d)) : null;
            return (
              <div key={e.id}>
                {header && <p className="eyebrow mt-3">{header}</p>}
                <EventRow e={e} people={people} sources={sources} first={i === 0 || Boolean(header)} compact />
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
