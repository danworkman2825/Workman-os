import Link from "next/link";
import type { CalEvent, CalSource } from "@/lib/calendar/types";
import { edgeStyle } from "@/lib/calendar/colors";
import { nowMs, timeLabel } from "@/lib/calendar/time";
import type { Person } from "@/lib/types";
import { Who } from "./who";

export function whenLabel(e: CalEvent) {
  if (e.allDay) return "All day";
  return timeLabel(e.start);
}

export function EventRow({ e, people, sources, first = false, compact = false, note = null }: { e: CalEvent; people: Person[]; sources: CalSource[]; first?: boolean; compact?: boolean; note?: string | null }) {
  const src = e.sourceId ? sources.find((s) => s.id === e.sourceId) : null;
  const sub = [note, e.location, src ? src.name : null, e.recurring ? "Repeats" : null].filter(Boolean).join(" · ");
  const now = nowMs();
  const past = e.end ? Date.parse(e.end) < now : Date.parse(e.start) < now - 3600000;
  return (
    <Link
      href={`/calendar/event/${encodeURIComponent(e.id)}`}
      className={`flex items-center gap-3 py-3 transition active:opacity-60 ${first ? "" : "border-t border-line"} ${past ? "opacity-50" : ""}`}
    >
      <i className="w-1 flex-none self-stretch rounded-full" style={edgeStyle(e.people, people)} aria-hidden />
      <span className={`flex-none text-sm font-extrabold ${compact ? "w-[48px]" : "w-[60px]"}`}>
        {whenLabel(e)}
        {!e.allDay && e.end && !compact && <span className="block text-[11px] font-semibold text-muted">{timeLabel(e.end)}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold leading-tight">{e.title}</span>
        {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
      </span>
      <Who ids={e.people} people={people} />
    </Link>
  );
}
