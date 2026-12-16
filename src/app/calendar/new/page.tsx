import Link from "next/link";
import { redirect } from "next/navigation";
import { EventForm } from "@/components/calendar/event-form";
import { calendarEditor } from "@/lib/calendar/access";
import { colorFor, inkOn } from "@/lib/calendar/colors";
import { calendar } from "@/lib/calendar/data";
import { personalCalendars } from "@/lib/calendar/routing";
import { denverDay } from "@/lib/calendar/time";
import { store } from "@/lib/store";

export default async function NewEvent({ searchParams }: PageProps<"/calendar/new">) {
  const sp = await searchParams;
  const editor = await calendarEditor();
  if (!editor) redirect("/calendar");
  const [people, sources] = await Promise.all([store.people(), calendar.sources().catch(() => [])]);
  const day = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : denverDay(new Date());
  const writable = sources.filter((s) => s.kind === "caldav" && s.enabled);
  const personal = Object.fromEntries([...personalCalendars(sources, people)].map(([pid, s]) => [pid, s.name]));
  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href="/calendar" className="eyebrow">← Calendar</Link>
      <h1 className="display text-[38px]">New event</h1>
      {writable.length === 0 && (
        <p className="text-sm font-medium text-muted">
          This saves in Workman. <Link href="/calendar/settings" className="font-bold text-ink underline">Connect Apple Calendar</Link> to have it land on everyone&apos;s iPhone too.
        </p>
      )}
      <EventForm
        values={{ title: "", notes: "", location: "", day, start: "17:00", endDay: day, end: "18:00", allDay: false, people: [], repeat: "none" }}
        people={people.map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, color: colorFor(p.id, people), ink: inkOn(colorFor(p.id, people)) }))}
        calendars={writable.map((s) => ({ id: s.id, name: s.name, isTarget: s.isTarget }))}
        editing={false}
        personal={personal}
      />
    </main>
  );
}
