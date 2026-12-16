import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteEvent } from "@/components/calendar/delete-event";
import { EventForm } from "@/components/calendar/event-form";
import { Who } from "@/components/calendar/who";
import { Card, InkCard } from "@/components/ui";
import { calendarEditor } from "@/lib/calendar/access";
import { colorFor, inkOn } from "@/lib/calendar/colors";
import { calendar } from "@/lib/calendar/data";
import { nameFor } from "@/lib/calendar/people";
import { dayLabel, denverDay, timeLabel } from "@/lib/calendar/time";
import { REPEAT_LABEL, repeatFromRule } from "@/lib/calendar/types";
import { store } from "@/lib/store";
import { valuesFor } from "../../form-values";

export default async function EventPage({ params, searchParams }: PageProps<"/calendar/event/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const [ev, people, editor, sources] = await Promise.all([calendar.event(decodeURIComponent(id)), store.people(), calendarEditor(), calendar.sources().catch(() => [])]);
  if (!ev) notFound();
  const src = ev.sourceId ? sources.find((s) => s.id === ev.sourceId) : null;
  const editable = Boolean(editor) && (!src || src.kind === "caldav");
  const editing = editable && sp.edit === "1";
  const startDay = denverDay(ev.start);
  const endDay = ev.end ? denverDay(new Date(Date.parse(ev.end) - (ev.allDay ? 1 : 0))) : startDay;
  const when = ev.allDay
    ? endDay !== startDay ? `${dayLabel(startDay, { weekday: "short", month: "short", day: "numeric" })} – ${dayLabel(endDay, { weekday: "short", month: "short", day: "numeric" })}` : "All day"
    : `${timeLabel(ev.start)}${ev.end ? ` – ${timeLabel(ev.end)}` : ""}`;
  const repeatText = ev.rrule ? REPEAT_LABEL[repeatFromRule(ev.rrule)] : ev.recurring ? "Repeats (set in Apple Calendar)" : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href={`/calendar?view=agenda&d=${startDay}`} className="eyebrow">← Calendar</Link>
      {editing ? (
        <>
          <h1 className="display text-[34px]">Edit</h1>
          {ev.recurring && <p className="text-sm font-medium text-muted">This repeats. Changes apply to every time it happens{src ? `, in Workman and in ${src.name}` : ""}.</p>}
          <EventForm values={valuesFor(ev)} people={people.map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, color: colorFor(p.id, people), ink: inkOn(colorFor(p.id, people)) }))} calendars={[]} editing />
        </>
      ) : (
        <>
          <InkCard className="p-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">
              {dayLabel(startDay, { weekday: "long", month: "long", day: "numeric" })}
            </p>
            <h1 className="display mt-2 text-[36px] md:text-[44px]">{ev.title}</h1>
            <p className="mt-2 text-lg font-extrabold">{when}</p>
            <div className="mt-4 flex items-center gap-3">
              <Who ids={ev.people} people={people} size={36} dark />
              <span className="text-sm text-[#D6D7D9]">{ev.people.length ? ev.people.map((x) => nameFor(x, people)).join(", ") : "Whole family"}</span>
            </div>
          </InkCard>

          <Card className="divide-y divide-line px-[18px]">
            {ev.location && (
              <div className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0"><p className="eyebrow">Where</p><p className="mt-0.5 font-bold">{ev.location}</p></div>
                <a href={`https://maps.apple.com/?q=${encodeURIComponent(ev.location)}`} className="flex-none rounded-btn border border-line px-3 py-2 text-xs font-bold uppercase">Directions</a>
              </div>
            )}
            {repeatText && <div className="py-3.5"><p className="eyebrow">Repeats</p><p className="mt-0.5 font-bold">{repeatText}</p></div>}
            {ev.notes && <div className="py-3.5"><p className="eyebrow">Notes</p><p className="mt-0.5 whitespace-pre-line text-[15px]">{ev.notes}</p></div>}
            <div className="py-3.5"><p className="eyebrow">Calendar</p><p className="mt-0.5 font-bold">{src ? `${src.name}${src.kind === "caldav" ? " · Apple" : " · read-only link"}` : "Workman"}</p></div>
          </Card>

          {editable && (
            <>
              <Link href={`/calendar/event/${encodeURIComponent(ev.id)}?edit=1`} className="rounded-btn bg-volt px-5 py-4 text-center text-base font-black uppercase italic text-onvolt">Edit</Link>
              <DeleteEvent id={ev.id} recurring={ev.recurring} where={src?.name ?? ""} />
            </>
          )}
          {editor && src?.kind === "ics" && <p className="text-sm text-muted">This comes from a read-only calendar link. Change it where it was made.</p>}
        </>
      )}
    </main>
  );
}
