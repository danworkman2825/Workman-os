import type { Person } from "@/lib/types";
import { colorFor, inkOn } from "@/lib/calendar/colors";
import { initialsFor, nameFor } from "@/lib/calendar/people";

/** Initials, overlapping. Empty means the whole family. */
export function Who({ ids, people, size = 24, dark = false }: { ids: string[]; people: Person[]; size?: number; dark?: boolean }) {
  if (!ids.length) {
    return <span className={`text-[10px] font-bold uppercase tracking-[0.12em] ${dark ? "text-[#D6D7D9]" : "text-muted"}`}>Family</span>;
  }
  return (
    <span className="flex flex-none -space-x-1.5" aria-label={ids.map((i) => nameFor(i, people)).join(", ")}>
      {ids.slice(0, 4).map((id) => (
        <span
          key={id}
          title={nameFor(id, people)}
          className={`grid place-items-center rounded-full font-black italic uppercase ring-2 ${dark ? "ring-[#111214]" : "ring-card"}`}
          style={{ width: size, height: size, fontSize: size * 0.4, background: colorFor(id, people), color: inkOn(colorFor(id, people)) }}
        >
          {initialsFor(id, people)}
        </span>
      ))}
      {ids.length > 4 && (
        <span className={`grid place-items-center rounded-full text-[10px] font-bold ring-2 ${dark ? "bg-white/20 ring-[#111214]" : "bg-soft ring-card"}`} style={{ width: size, height: size }}>
          +{ids.length - 4}
        </span>
      )}
    </span>
  );
}
