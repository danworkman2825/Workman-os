"use client";

import { useState, useTransition } from "react";
import { postGig, type Confirm, type GigForm, type SaveResult } from "@/app/draft/actions";
import { ChoreIcon } from "@/components/chore-icon";
import { ParentPin, type Grownup } from "@/components/parent-pin";
import { chip, field, Sheet } from "@/components/sheet";
import { GIG_IDEAS, SEASON_LABEL, type GigIdea, type Season } from "@/lib/house-ideas";

type Filter = "all" | "season" | "inside" | "outside";
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Ideas for paid gigs. A parent sets every price; nothing is posted until they do. */
export function GigIdeas({ kids, parents, needsPin, season, taken, okay = null }: {
  kids: { id: string; name: string }[]; parents: Grownup[]; needsPin: boolean; season: Season; taken: string[];
  /** A parent who already entered their PIN on this screen a moment ago. */
  okay?: Confirm;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [posted, setPosted] = useState<string[]>([]);
  const [by, setBy] = useState<Confirm>(okay);

  // Out-of-season ideas stay out of the way until their season.
  const fits = (g: GigIdea) => (!g.season || g.season === season) && (filter === "all" || (filter === "season" ? g.season === season : g.where === filter));
  const list = GIG_IDEAS.filter(fits).filter((g) => posted.some((t) => same(t, g.title)) || !taken.some((t) => same(t, g.title)));
  const filters: [Filter, string][] = [["all", "All"], ["season", SEASON_LABEL[season]], ["inside", "Inside"], ["outside", "Outside"]];

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {filters.map(([f, label]) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={chip(filter === f)}>{label}</button>)}
      </div>
      <ul className="mt-3 rounded-card border border-line bg-card px-4 text-ink">
        {list.map((g) => {
          const done = posted.some((t) => same(t, g.title));
          return (
            <li key={g.title} className="flex items-center gap-3 border-t border-line py-3 first:border-0">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-[12px] bg-soft"><ChoreIcon title={g.title} size={22} /></span>
              <span className="min-w-0 flex-1 text-[16px] font-bold">{g.title}</span>
              {done ? (
                <span className="flex-none px-2 text-[14px] font-bold text-muted">Posted</span>
              ) : (
                <button type="button" onClick={() => setOpen(g.title)} aria-label={`Add ${g.title}`} className="min-h-11 flex-none rounded-full bg-volt px-5 text-[14px] font-extrabold text-onvolt">Add</button>
              )}
            </li>
          );
        })}
        {list.length === 0 && <li className="py-6 text-center text-[15px] text-muted">You&apos;ve posted all of these.</li>}
      </ul>
      <button type="button" onClick={() => setOpen("")} className="mt-3 min-h-[52px] w-full rounded-btn border border-ring bg-card text-[16px] font-bold text-ink">Write my own</button>
      {open !== null && (
        <GigSheet
          key={open}
          title={open}
          kids={kids}
          parents={parents}
          by={by}
          needsPin={needsPin}
          onClose={() => setOpen(null)}
          onPosted={(title, who) => { setPosted((p) => [...p, title]); setBy(who); setOpen(null); }}
        />
      )}
      <p role="status" className={posted.length ? "mt-3 text-center text-[15px] font-bold" : "sr-only"}>{posted.length > 0 && `Posted: ${posted.at(-1)}`}</p>
    </div>
  );
}

function GigSheet({ title, kids, parents, by, needsPin, onClose, onPosted }: {
  title: string; kids: { id: string; name: string }[]; parents: Grownup[]; by: Confirm; needsPin: boolean; onClose: () => void; onPosted: (title: string, by: Confirm) => void;
}) {
  const [d, setD] = useState<GigForm>({ title, dollars: "", points: "", person: null, repeats: false });
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, run] = useTransition();
  const set = (p: Partial<GigForm>) => { setError(null); setD((x) => ({ ...x, ...p })); };

  const post = async (who: Confirm): Promise<SaveResult> => {
    const r = await postGig(d, who).catch(() => ({ ok: false as const, reason: "That didn't save. Check your connection and try again." }));
    if (r.ok) onPosted(d.title, who);
    return r;
  };
  const submit = () => {
    if (!d.title.trim()) return setError("Give the gig a name.");
    if (!Number(d.dollars.replace(/[$,\s]/g, "")) && !Number(d.points)) return setError("Set what it pays: dollars, points or both.");
    if (needsPin && !by) return setAsking(true);
    run(async () => {
      const r = await post(by);
      if (r.ok) return;
      if ("pin" in r) setAsking(true);
      else setError(r.reason);
    });
  };

  if (asking)
    return (
      <ParentPin
        parents={parents}
        onClose={() => setAsking(false)}
        onPin={async (who) => {
          const r = await post(who);
          // A problem with the gig itself belongs back on the form, not on the PIN pad.
          if (!r.ok && !("pin" in r)) { setError(r.reason); setAsking(false); }
          return r;
        }}
      />
    );

  return (
    <Sheet title={title || "New gig"} busy={busy} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {!title && (
          <label className="mt-2 block text-[14px] font-bold">
            Gig
            <input value={d.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} placeholder="Like Clean the windows" autoComplete="off" className={`${field} mt-2`} />
          </label>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block text-[14px] font-bold">
            What it pays
            <span className="relative mt-2 block">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] font-semibold text-muted" aria-hidden>$</span>
              <input value={d.dollars} onChange={(e) => set({ dollars: e.target.value })} inputMode="decimal" placeholder="You decide" autoComplete="off" className={`${field} pl-8`} />
            </span>
          </label>
          <label className="block text-[14px] font-bold">
            Points <span className="font-medium text-muted">(optional)</span>
            <input value={d.points} onChange={(e) => set({ points: e.target.value.replace(/\D/g, "") })} inputMode="numeric" placeholder="0" autoComplete="off" className={`${field} mt-2`} />
          </label>
        </div>
        <fieldset className="mt-4">
          <legend className="text-[14px] font-bold">Who can take it</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={!d.person} onClick={() => set({ person: null })} className={chip(!d.person)}>Anyone</button>
            {kids.map((k) => <button key={k.id} type="button" aria-pressed={d.person === k.id} onClick={() => set({ person: k.id })} className={chip(d.person === k.id)}>{k.name}</button>)}
          </div>
        </fieldset>
        <fieldset className="mt-4">
          <legend className="text-[14px] font-bold">After it&apos;s done and paid</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={!d.repeats} onClick={() => set({ repeats: false })} className={chip(!d.repeats)}>Just once</button>
            <button type="button" aria-pressed={d.repeats} onClick={() => set({ repeats: true })} className={chip(d.repeats)}>Post it again</button>
          </div>
        </fieldset>
        <p role="alert" className={error ? "mt-3 text-[14px] font-bold text-[#c2410c]" : "sr-only"}>{error}</p>
        <button disabled={busy} className="mt-5 min-h-[52px] w-full rounded-btn bg-volt text-[16px] font-extrabold text-onvolt disabled:opacity-60">{busy ? "Posting" : "Post this gig"}</button>
      </form>
    </Sheet>
  );
}
