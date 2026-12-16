import { denverDay, denverHM } from "@/lib/calendar/time";
import { repeatFromRule, type CalEvent } from "@/lib/calendar/types";
import type { FormValues } from "@/components/calendar/event-form";

export function valuesFor(e: CalEvent): FormValues {
  const endInstant = e.end ? new Date(Date.parse(e.end) - (e.allDay ? 1 : 0)) : new Date(e.start);
  const repeat = e.rrule ? repeatFromRule(e.rrule) : e.recurring ? "keep" : "none";
  return {
    id: e.id,
    title: e.title,
    notes: e.notes ?? "",
    location: e.location ?? "",
    day: denverDay(e.start),
    start: e.allDay ? "17:00" : denverHM(e.start),
    endDay: denverDay(endInstant),
    end: e.allDay ? "18:00" : denverHM(e.end ?? new Date(Date.parse(e.start) + 3600000).toISOString()),
    allDay: e.allDay,
    people: e.people,
    repeat: e.sourceId && e.recurring ? "keep" : repeat,
    repeatNote: e.recurring ? "Keep the current repeat" : undefined,
  };
}
