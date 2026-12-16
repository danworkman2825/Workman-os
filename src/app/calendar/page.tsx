import Link from "next/link";
import { EventRow } from "@/components/calendar/event-row";
import { CalendarPulse } from "@/components/calendar/pulse";
import { Who } from "@/components/calendar/who";
import { Card, InkCard } from "@/components/ui";
import { calendarEditor } from "@/lib/calendar/access";
import { calendar } from "@/lib/calendar/data";
import { colorFor, edgeStyle, inkOn } from "@/lib/calendar/colors";
import { initialsFor, nameFor } from "@/lib/calendar/people";
import { addDays, dayLabel, denverDay, denverToDate, nowMs, timeLabel, weekdayOf } from "@/lib/calendar/time";
import { GRANDPARENTS, type CalEvent, type CalSource } from "@/lib/calendar/types";
import { store } from "@/lib/store";
import type { Person } from "@/lib/types";

type View = "agenda" | "week" | "month";

function href(p: { view: View; d: string; who: string | null }, patch: Partial<{ view: View; d: string; who: string | null }>) {
  const n = { ...p, ...patch };
  const q = new URLSearchParams({ view: n.view, d: n.d });
  if (n.who) q.set("who", n.who);
  return `/calendar?${q}`;
}

/** Days an event covers, in Denver. */
function daysOf(e: CalEvent): string[] {
  const s = denverDay(e.start);
  const endInstant = e.end ? new Date(Date.parse(e.end) - 1) : new Date(e.start);
  const last = denverDay(endInstant < new Date(e.start) ? new Date(e.start) : endInstant);
  const out = [s];
  for (let d = s; d < last && out.length < 62; ) out.push((d = addDays(d, 1)));
  return out;
}

function byDay(events: CalEvent[]) {
  const m = new Map<string, CalEvent[]>();
  for (const e of events) for (const d of daysOf(e)) m.set(d, [...(m.get(d) ?? []), e]);
  for (const [, list] of m) list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
  return m;
}

function untilLabel(iso: string) {
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60000);
  if (mins <= 0) return "Now";
  if (mins < 60) return `In ${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 24) return `In ${h} hr`;
  const d = Math.round(h / 24);
  return d === 1 ? "Tomorrow" : `In ${d} days`;
}

function syncedLabel(sources: CalSource[]) {
  const on = sources.filter((s) => s.enabled);
  if (!on.length) return null;
  const err = on.find((s) => s.lastError);
  if (err) return { text: "Sync problem", bad: true };
  const last = Math.max(...on.map((s) => (s.lastSyncedAt ? Date.parse(s.lastSyncedAt) : 0)));
  if (!last) return { text: "Syncing…", bad: false };
  const m = Math.round((Date.now() - last) / 60000);
  return { text: m < 1 ? "Synced just now" : m < 60 ? `Synced ${m} min ago` : `Synced ${Math.round(m / 60)} hr ago`, bad: false };
}

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const sp = await searchParams;
  const today = denverDay(new Date());
  const view: View = sp.view === "week" || sp.view === "month" ? sp.view : "agenda";
  const d = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const who = typeof sp.who === "string" ? sp.who : null;
  const p = { view, d, who };

  // Range per view
  let from: string, days: number;
  if (view === "week") { from = addDays(d, -((weekdayOf(d) + 6) % 7)); days = 7; }
  else if (view === "month") {
    const first = `${d.slice(0, 8)}01`;
    from = addDays(first, -((weekdayOf(first) + 6) % 7));
    days = 42;
  } else { from = d; days = 14; }
  const to = addDays(from, days);

  const startMs = nowMs();
  const [people, editor, sources, all, soon] = await Promise.all([
    store.people(),
    calendarEditor(),
    calendar.sources().catch(() => [] as CalSource[]),
    calendar.events(denverToDate(from).toISOString(), denverToDate(to).toISOString()),
    calendar.events(new Date(startMs - 3600000).toISOString(), new Date(startMs + 14 * 86400000).toISOString()),
  ]);
  const events = who ? all.filter((e) => e.people.length === 0 || e.people.includes(who)) : all;
  const grouped = byDay(events);
  const nowIso = new Date().toISOString();
  const upcoming = soon
    .filter((e) => !e.allDay && (!e.end || e.end > nowIso) && (!who || e.people.length === 0 || e.people.includes(who)));
  const next = upcoming[0];
  const synced = syncedLabel(sources);
  const filterPeople: { id: string; initials: string; name: string }[] = [
    ...people.map((x) => ({ id: x.id, initials: x.initials, name: x.displayName })),
    { id: GRANDPARENTS, initials: "GP", name: "Grandparents" },
  ];

  const step = view === "month" ? null : view === "week" ? 7 : 14;
  const prev = view === "month" ? `${addDays(`${d.slice(0, 8)}01`, -1).slice(0, 8)}01` : addDays(d, -step!);
  const nextD = view === "month" ? `${addDays(`${d.slice(0, 8)}01`, 32).slice(0, 8)}01` : addDays(d, step!);
  const rangeTitle = view === "month"
    ? dayLabel(`${d.slice(0, 8)}15`, { month: "long", year: "numeric" })
    : view === "week" ? `${dayLabel(from, { month: "short", day: "numeric" })} – ${dayLabel(addDays(from, 6), { month: "short", day: "numeric" })}`
    : d === today ? "Next 2 weeks" : `From ${dayLabel(d)}`;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1240px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))] md:px-8">
      <CalendarPulse />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/" className="eyebrow">← Board</Link>
          <h1 className="display mt-2 text-[40px] md:text-[46px]">Calendar</h1>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {synced ? (
            <Link href={editor ? "/calendar/settings" : "/calendar"} className={`order-last whitespace-nowrap rounded-btn border px-3 py-2 text-xs font-bold uppercase tracking-wide sm:order-none ${synced.bad ? "border-ink" : "border-line text-muted"}`}>
              <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${synced.bad ? "bg-ink" : "bg-volt ring-1 ring-ink/20"}`} />
              {synced.text}
            </Link>
          ) : editor ? (
            <Link href="/calendar/settings" className="rounded-btn border border-line bg-card px-3 py-2 text-xs font-bold uppercase tracking-wide">Connect Apple Calendar</Link>
          ) : null}
          {editor && <Link href="/calendar/settings" aria-label="Calendar settings" className="rounded-btn border border-line bg-card px-3 py-2 text-xs font-bold uppercase tracking-wide">Settings</Link>}
          {editor && <Link href={`/calendar/new?d=${d >= today ? d : today}`} className="rounded-btn bg-volt px-4 py-2.5 text-sm font-black uppercase italic text-onvolt">+ Add</Link>}
        </div>
      </header>

      {next && (
        <Link href={`/calendar/event/${encodeURIComponent(next.id)}`} className="block">
          <InkCard className="flex flex-col gap-3 p-5 md:flex-row md:items-end md:justify-between md:p-6">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">
                Next up <span className="ml-2 rounded-[6px] bg-volt px-1.5 py-0.5 text-onvolt">{untilLabel(next.start)}</span>
              </p>
              <p className="display mt-2 truncate text-[32px] md:text-[40px]">{next.title}</p>
              <p className="mt-1 text-sm text-[#D6D7D9]">
                {denverDay(next.start) === today ? "Today" : dayLabel(denverDay(next.start), { weekday: "long" })} {timeLabel(next.start)}
                {next.end ? `–${timeLabel(next.end)}` : ""}{next.location ? ` · ${next.location}` : ""}
              </p>
            </div>
            <Who ids={next.people} people={people} size={34} dark />
          </InkCard>
        </Link>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="View" className="flex rounded-btn border border-line bg-card p-1">
          {(["agenda", "week", "month"] as View[]).map((v) => (
            <Link key={v} href={href(p, { view: v })} aria-current={view === v ? "page" : undefined}
              className={`rounded-[6px] px-3.5 py-2 text-xs font-black uppercase italic tracking-wide ${view === v ? "bg-inv text-oninv" : "text-muted"}`}>
              {v === "agenda" ? "List" : v}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <Link href={href(p, { d: prev })} aria-label="Earlier" className="grid h-9 w-9 place-items-center rounded-btn border border-line bg-card text-lg font-black">‹</Link>
          <Link href={href(p, { d: today })} className="rounded-btn border border-line bg-card px-3 py-2 text-xs font-bold uppercase tracking-wide">Today</Link>
          <Link href={href(p, { d: nextD })} aria-label="Later" className="grid h-9 w-9 place-items-center rounded-btn border border-line bg-card text-lg font-black">›</Link>
          <span className="ml-2 text-sm font-extrabold">{rangeTitle}</span>
        </div>
      </div>

      <nav aria-label="Whose calendar" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        <Link href={href(p, { who: null })} className={`flex-none rounded-btn px-3 py-2 text-xs font-black uppercase italic ${!who ? "bg-inv text-oninv" : "border border-line bg-card text-muted"}`}>Everyone</Link>
        {filterPeople.map((x) => (
          <Link key={x.id} href={href(p, { who: x.id })} title={x.name}
            className={`flex flex-none items-center gap-1.5 rounded-btn py-1.5 pl-1.5 pr-3 text-xs font-bold ${who === x.id ? "bg-inv text-oninv" : "border border-line bg-card"}`}>
            <span className="grid h-6 w-6 place-items-center rounded-full text-[10px] font-black italic uppercase" style={{ background: colorFor(x.id, people), color: inkOn(colorFor(x.id, people)) }}>{x.initials}</span>
            {x.name}
          </Link>
        ))}
      </nav>

      {view === "agenda" && <Agenda from={from} days={days} today={today} grouped={grouped} people={people} sources={sources} editor={Boolean(editor)} />}
      {view === "week" && <Week from={from} today={today} grouped={grouped} people={people} />}
      {view === "month" && <Month from={from} month={d.slice(0, 7)} today={today} grouped={grouped} people={people} p={p} />}

      {who && <p className="text-xs text-muted">Showing {nameFor(who, people)}&apos;s events plus whole-family ones.</p>}
    </main>
  );
}

function DayHead({ day, today }: { day: string; today: string }) {
  const rel = day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : null;
  return (
    <div className="flex items-baseline gap-2">
      {rel && <span className="display text-[20px]">{rel}</span>}
      <span className={rel ? "eyebrow" : "display text-[20px]"}>{dayLabel(day, { weekday: rel ? "short" : "long", month: "short", day: "numeric" })}</span>
    </div>
  );
}

function Agenda({ from, days, today, grouped, people, sources, editor }: { from: string; days: number; today: string; grouped: Map<string, CalEvent[]>; people: Person[]; sources: CalSource[]; editor: boolean }) {
  const list = Array.from({ length: days }, (_, i) => addDays(from, i)).filter((d) => grouped.has(d) || d === today || d === from);
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {list.map((day) => {
        // A multi-day event shows once (its first day in view, and today), not on every day it covers.
        const evs = (grouped.get(day) ?? []).filter((e) => {
          const span = daysOf(e);
          return span.length === 1 || day === span[0] || day === from || day === today;
        });
        if (!evs.length && day !== today && day !== from) return null;
        return (
          <Card key={day} className={`px-[18px] py-4 ${day === today ? "ring-2 ring-ink" : ""}`}>
            <DayHead day={day} today={today} />
            {evs.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Nothing planned.{editor ? " " : ""}{editor && <Link href={`/calendar/new?d=${day}`} className="font-bold text-ink underline">Add something</Link>}</p>
            ) : (
              <div className="mt-1">
                {evs.map((e, i) => {
                  const span = daysOf(e);
                  const through = span.length > 1 ? `Through ${dayLabel(span[span.length - 1], { weekday: "short", month: "short", day: "numeric" })}` : null;
                  return <EventRow key={e.id + day} e={e} people={people} sources={sources} first={i === 0} note={through} />;
                })}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function Week({ from, today, grouped, people }: { from: string; today: string; grouped: Map<string, CalEvent[]>; people: Person[] }) {
  return (
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-7">
      {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((day) => {
        const evs = grouped.get(day) ?? [];
        const isToday = day === today;
        return (
          <section key={day} className={`flex min-h-[120px] flex-col rounded-card border bg-card p-3 md:min-h-[420px] ${isToday ? "border-ink ring-1 ring-ink" : "border-line"}`}>
            <div className="mb-2 flex items-center justify-between md:flex-col md:items-start">
              <span className="eyebrow">{dayLabel(day, { weekday: "short" })}</span>
              <span className={`display grid h-9 min-w-9 place-items-center rounded-full px-1 text-[22px] ${isToday ? "bg-volt text-onvolt" : ""}`}>{Number(day.slice(8))}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              {evs.length === 0 && <span className="text-xs text-muted">Free</span>}
              {evs.map((e) => (
                <Link key={e.id} href={`/calendar/event/${encodeURIComponent(e.id)}`} className={`relative overflow-hidden rounded-[8px] py-2 pl-3.5 pr-2.5 transition active:opacity-60 ${e.allDay ? "bg-inv text-oninv" : "bg-soft"}`}>
                  <i className="absolute inset-y-0 left-0 w-[5px]" style={edgeStyle(e.people, people)} aria-hidden />
                  <span className="block text-[11px] font-extrabold">{e.allDay ? "All day" : timeLabel(e.start)}</span>
                  <span className="line-clamp-2 block text-[13px] font-bold leading-tight">{e.title}</span>
                  {e.people.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {e.people.map((x) => (
                        <span key={x} className="rounded-[4px] px-1 py-px text-[9px] font-black italic uppercase" style={{ background: colorFor(x, people), color: inkOn(colorFor(x, people)) }}>{initialsFor(x, people)}</span>
                      ))}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Month({ from, month, today, grouped, people, p }: { from: string; month: string; today: string; grouped: Map<string, CalEvent[]>; people: Person[]; p: { view: View; d: string; who: string | null } }) {
  return (
    <div className="overflow-hidden rounded-card border border-line bg-card">
      <div className="grid grid-cols-7 border-b border-line">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => <span key={w} className="eyebrow px-2 py-2 text-center">{w}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: 42 }, (_, i) => addDays(from, i)).map((day, i) => {
          const evs = grouped.get(day) ?? [];
          const inMonth = day.startsWith(month);
          return (
            <Link key={day} href={href(p, { view: "agenda", d: day })}
              className={`flex min-h-[74px] flex-col gap-1 p-1.5 md:min-h-[112px] md:p-2 ${i % 7 ? "border-l border-line" : ""} ${i >= 7 ? "border-t border-line" : ""} ${inMonth ? "" : "bg-canvas/60 text-muted"}`}>
              <span className={`grid h-7 w-7 place-items-center rounded-full text-[13px] font-black italic ${day === today ? "bg-volt text-onvolt" : ""}`}>{Number(day.slice(8))}</span>
              <span className="hidden flex-col gap-0.5 md:flex">
                {evs.slice(0, 3).map((e) => (
                  <span key={e.id} className={`truncate rounded-[4px] border-l-[4px] px-1.5 py-0.5 text-[11px] font-bold ${e.allDay ? "bg-inv text-oninv" : "bg-soft"}`} style={{ borderLeftColor: e.people.length ? colorFor(e.people[0], people) : "var(--wos-ink)" }}>
                    {!e.allDay && <b className="mr-1 font-extrabold">{timeLabel(e.start)}</b>}{e.title}
                  </span>
                ))}
                {evs.length > 3 && <span className="px-1 text-[10px] font-bold text-muted">+{evs.length - 3} more</span>}
              </span>
              {evs.length > 0 && (
                <span className="flex gap-0.5 md:hidden" aria-label={`${evs.length} events`}>
                  {evs.slice(0, 4).map((e) => <i key={e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: e.people.length ? colorFor(e.people[0], people) : "var(--wos-ink)" }} />)}
                </span>
              )}
              {evs.length > 0 && <span className="sr-only">{evs.map((e) => e.title).join(", ")}</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
