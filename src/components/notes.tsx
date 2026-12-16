import { noteSeen } from "@/app/note-actions";
import { fmtTime } from "@/lib/agent/time";
import type { BoardNote } from "@/lib/notes";
import type { Person } from "@/lib/types";
import { SubmitButton } from "./submit-button";

/**
 * Notes from Mom and Dad (often sent by their AI routines) at the top of the kitchen board and a kid's screen.
 * `me` set = the kid's own screen: shows their notes and family notes, with "Got it" on their own.
 */
export function NotesStrip({ notes, people, me }: { notes: BoardNote[]; people: Person[]; me?: Person }) {
  const shown = (me ? notes.filter((n) => !n.forPerson || n.forPerson === me.id) : notes).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!shown.length) return null;
  const who = (id: string | null) => people.find((p) => p.id === id)?.displayName ?? null;
  return (
    <div className="flex flex-col gap-2" aria-label="Notes">
      {shown.map((n) => {
        const from = who(n.fromPerson);
        const to = who(n.forPerson);
        return (
          <section key={n.id} className="flex items-start justify-between gap-3 rounded-card border-2 border-ink bg-card px-4 py-3">
            <div className="min-w-0">
              <p className="eyebrow">
                {me ? (to ? "For you" : "Everyone") : to ? `For ${to}` : "Everyone"}
                {from ? ` · from ${from}` : ""} · {fmtTime(n.createdAt)}
              </p>
              <p className="mt-1 text-base font-extrabold leading-snug">{n.body}</p>
            </div>
            {me && n.forPerson === me.id && (
              <form action={noteSeen.bind(null, n.id)} className="flex-none">
                <SubmitButton pending="…" className="rounded-btn border border-line px-3 py-2 text-[11px] font-extrabold uppercase">
                  Got it
                </SubmitButton>
              </form>
            )}
          </section>
        );
      })}
    </div>
  );
}
