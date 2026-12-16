"use client";

import { useActionState, useState } from "react";
import { saveEvent, type FormState } from "@/app/calendar/actions";
import { SubmitButton } from "@/components/submit-button";
import { REPEAT_LABEL, GRANDPARENTS, type Repeat } from "@/lib/calendar/types";

export type FormPerson = { id: string; name: string; initials: string; color: string; ink: string };
export type FormValues = {
  id?: string;
  title: string; notes: string; location: string;
  day: string; start: string; endDay: string; end: string; allDay: boolean;
  people: string[];
  repeat: Repeat | "keep";
  repeatNote?: string; // "Repeats in Apple Calendar" for rules Workman can't show
};

const field = "w-full min-w-0 rounded-btn border border-line bg-canvas px-3 py-3 text-[15px] font-semibold";
const label = "eyebrow mb-1.5 block";

export function EventForm({ values, people, calendars, editing, personal = {} }: {
  values: FormValues;
  people: FormPerson[];
  calendars: { id: string; name: string; isTarget: boolean }[];
  editing: boolean;
  /** person id → their own Apple calendar's name */
  personal?: Record<string, string>;
}) {
  const [state, action] = useActionState<FormState, FormData>(saveEvent, { error: null });
  const [allDay, setAllDay] = useState(values.allDay);
  const [who, setWho] = useState<string[]>(values.people);
  const toggle = (id: string) => setWho((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));
  const everyone = [...people, { id: GRANDPARENTS, name: "Grandparents", initials: "GP", color: "#7C3AED", ink: "#FFFFFF" }];

  return (
    <form action={action} className="flex flex-col gap-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      {who.map((id) => <input key={id} type="hidden" name="people" value={id} />)}

      <input name="title" required defaultValue={values.title} placeholder="Rocky to soccer" aria-label="What"
        className="w-full rounded-btn border border-line bg-card px-4 py-4 text-[22px] font-black italic uppercase placeholder:normal-case placeholder:not-italic placeholder:font-semibold placeholder:text-muted" />

      <div>
        <span className={label}>Who</span>
        <div className="flex flex-wrap gap-2">
          {everyone.map((p) => {
            const on = who.includes(p.id);
            return (
              <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={on}
                className={`flex items-center gap-2 rounded-btn border py-2 pl-2 pr-3 text-sm font-bold transition ${on ? "border-ink bg-inv text-oninv" : "border-line bg-card"}`}>
                <span className="grid h-7 w-7 place-items-center rounded-full text-[11px] font-black italic uppercase" style={{ background: p.color, color: p.ink }}>{p.initials}</span>
                {p.name}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-muted">{who.length ? "" : "Nobody picked means the whole family."}</p>
      </div>

      <label className="flex items-center justify-between rounded-btn border border-line bg-card px-4 py-3">
        <span className="text-[15px] font-bold">All day</span>
        <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-5 w-5 accent-[#111214]" />
      </label>

      <div className={`grid gap-3 ${allDay ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
        <div>
          <label className={label} htmlFor="day">{allDay ? "From" : "Day"}</label>
          <input id="day" name="day" type="date" required defaultValue={values.day} className={field} />
        </div>
        {allDay ? (
          <div>
            <label className={label} htmlFor="endDay">To</label>
            <input id="endDay" name="endDay" type="date" defaultValue={values.endDay} className={field} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label} htmlFor="start">Starts</label>
              <input id="start" name="start" type="time" required defaultValue={values.start} className={field} />
            </div>
            <div>
              <label className={label} htmlFor="end">Ends</label>
              <input id="end" name="end" type="time" defaultValue={values.end} className={field} />
            </div>
          </div>
        )}
      </div>

      <div>
        <label className={label} htmlFor="location">Where</label>
        <input id="location" name="location" defaultValue={values.location} placeholder="Fireside Fields" className={field} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className={label} htmlFor="repeat">Repeats</label>
          <select id="repeat" name="repeat" defaultValue={values.repeat} className={field}>
            {values.repeat === "keep" && <option value="keep">{values.repeatNote ?? "Keep as is"}</option>}
            {(Object.keys(REPEAT_LABEL) as Repeat[]).map((r) => <option key={r} value={r}>{REPEAT_LABEL[r]}</option>)}
          </select>
        </div>
        {!editing && (
          <div>
            <label className={label} htmlFor="calendar">Save to</label>
            <select id="calendar" name="calendar" defaultValue={Object.keys(personal).length ? "auto" : calendars.find((c) => c.isTarget)?.id ?? "workman"} className={field}>
              {Object.keys(personal).length > 0 && <option value="auto">Automatic: by who it&apos;s for</option>}
              {calendars.map((c) => <option key={c.id} value={c.id}>{c.name} (Apple)</option>)}
              <option value="workman">Workman only</option>
            </select>
            {Object.keys(personal).length > 0 && (
              <p className="mt-1.5 text-xs text-muted">
                Automatic goes to {who.length === 1 && personal[who[0]] ? `${personal[who[0]]}, so it shows in that color on every iPhone` : calendars.find((c) => c.isTarget)?.name ?? "Workman only"}.
              </p>
            )}
          </div>
        )}
      </div>

      <div>
        <label className={label} htmlFor="notes">Notes</label>
        <textarea id="notes" name="notes" rows={3} defaultValue={values.notes} placeholder="Who drives, what to bring" className={field} />
      </div>

      {state.error && <p role="alert" className="rounded-btn border border-ink px-3 py-2.5 text-sm font-bold">{state.error}</p>}

      <SubmitButton pending="Saving…" className="rounded-btn bg-volt px-5 py-4 text-base font-black uppercase italic text-onvolt">
        {editing ? "Save changes" : "Add to calendar"}
      </SubmitButton>
    </form>
  );
}
