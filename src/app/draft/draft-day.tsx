"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { ChevronRight, X } from "lucide-react";
import { ChoreIcon } from "@/components/chore-icon";
import { GigIdeas } from "@/components/gig-ideas";
import { ParentPin, type Grownup } from "@/components/parent-pin";
import { chip, field, Sheet } from "@/components/sheet";
import { Avatar } from "@/components/ui";
import { JOB_IDEAS, type Season } from "@/lib/house-ideas";
import { DAY_NAMES, EVERY_DAY, PARTS, partWord, sameDays, SCHOOL_DAYS, WEEKENDS, whenLabel } from "@/lib/jobs";
import { THEME_ART, THEME_CARD, type KidTheme } from "@/lib/kid-themes";
import type { Part } from "@/lib/types";
import { startLineup, type Confirm, type SaveResult } from "./actions";

type Kid = { id: string; name: string; initials: string; color: string; theme: KidTheme | null };
/** `off` is a house job that isn't on anyone's list right now; `kid` is who had it last. */
type Job = { id: string; title: string; when: string; kid: string | null; off: boolean };
type NewJob = { id: string; title: string; part: Part; days: number[] | null };
/** A draft in progress. Kept on this device only, so a closed tab or a sleepy iPad doesn't lose it. */
type Deal = { deck: string[]; placed: Record<string, string>; order: string[]; added: NewJob[]; total: number; at: number };

const KEY = "wos-draft-day";
const KEEP_MS = 3 * 24 * 3600 * 1000;
const DARK = "bg-[radial-gradient(circle_at_50%_22%,#2b5751,#112524_62%)] text-[#f9faf6]";

function remember(d: Deal | null) {
  try {
    if (d) localStorage.setItem(KEY, JSON.stringify(d));
    else localStorage.removeItem(KEY);
  } catch { /* private mode: the draft still works, it just won't survive a reload */ }
}
const readSaved = () => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw && Date.now() - (JSON.parse(raw) as Deal).at < KEEP_MS ? raw : null;
  } catch {
    return null;
  }
};

/** A saved draft that still makes sense: jobs or kids that are gone since then drop out. */
function revive(raw: string | null, jobs: Job[], kids: Kid[]): Deal | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Deal;
    const ids = new Set([...jobs.map((j) => j.id), ...d.added.map((a) => a.id)]);
    const kidIds = new Set(kids.map((k) => k.id));
    const placed = Object.fromEntries(Object.entries(d.placed).filter(([id, k]) => ids.has(id) && kidIds.has(k)));
    const order = d.order.filter((id) => placed[id]);
    const deck = d.deck.filter((id) => ids.has(id) && !placed[id]);
    return order.length + deck.length ? { ...d, placed, order, deck, total: order.length + deck.length } : null;
  } catch {
    return null;
  }
}

function shuffled<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function DraftDay({ kids, parents, needsPin, jobs, afterNoon, season, gigTitles }: {
  kids: Kid[]; parents: Grownup[]; needsPin: boolean; jobs: Job[]; afterNoon: boolean; season: Season; gigTitles: string[];
}) {
  const [deal, setDeal] = useState<Deal | null>(null);
  const [started, setStarted] = useState<{ by: Confirm; tomorrow: boolean } | null>(null);
  const raw = useSyncExternalStore(() => () => {}, readSaved, () => null);
  const update = (d: Deal | null) => { remember(d); setDeal(d); };

  if (started)
    return (
      <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-5 px-5 pb-[max(32px,env(safe-area-inset-bottom))] pt-[max(22px,env(safe-area-inset-top))]">
        <section className={`rounded-[22px] p-6 ${DARK}`}>
          <h1 className="display text-[34px]">Lineup&apos;s set. Nice work, team!</h1>
          <p className="mt-2 text-[16px] text-[#c5d3ce]">{started.tomorrow ? "Everyone starts their new jobs tomorrow." : "New jobs are on everyone's list now."}</p>
          <Link href="/" className="mt-5 grid min-h-[52px] place-items-center rounded-btn bg-volt text-[16px] font-extrabold text-onvolt">Back to the board</Link>
        </section>
        <section>
          <h2 className="display text-[24px]">Want to post a few gigs?</h2>
          <p className="mb-3 mt-1 text-[15px] text-muted">Extra work for extra pay. Ask who&apos;d like what.</p>
          <GigIdeas kids={kids} parents={parents} needsPin={needsPin} okay={started.by} season={season} taken={gigTitles} />
        </section>
      </main>
    );

  if (!deal) {
    const saved = revive(raw, jobs, kids);
    return (
      <Setup
        kids={kids}
        jobs={jobs}
        saved={saved}
        onResume={update}
        onStart={(ids, added) => update({ deck: shuffled(ids), placed: {}, order: [], added, total: ids.length, at: Date.now() })}
      />
    );
  }

  const cards = new Map<string, Job>([...jobs, ...deal.added.map((a) => ({ id: a.id, title: a.title, when: whenLabel(a), kid: null, off: false }))].map((j) => [j.id, j]));
  if (deal.deck.length) return <Table kids={kids} cards={cards} deal={deal} update={update} />;
  return (
    <Lineup
      kids={kids}
      parents={parents}
      needsPin={needsPin}
      cards={cards}
      deal={deal}
      update={update}
      afterNoon={afterNoon}
      onStarted={(by, tomorrow) => { remember(null); setStarted({ by, tomorrow }); }}
    />
  );
}

// ---------- Before the draft: which jobs are in ----------
function Setup({ kids, jobs, saved, onResume, onStart }: {
  kids: Kid[]; jobs: Job[]; saved: Deal | null; onResume: (d: Deal) => void; onStart: (ids: string[], added: NewJob[]) => void;
}) {
  // Jobs that are off the lists start unchecked, unless every house job is off (a fresh start).
  const [out, setOut] = useState<string[]>(() => (jobs.some((j) => !j.off) ? jobs.filter((j) => j.off).map((j) => j.id) : []));
  const [added, setAdded] = useState<NewJob[]>([]);
  const [adding, setAdding] = useState(false);
  const picked = [...jobs.filter((j) => !out.includes(j.id)).map((j) => j.id), ...added.map((a) => a.id)];
  const name = (id: string | null) => kids.find((k) => k.id === id)?.name;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[900px] flex-col gap-4 px-5 pt-[max(18px,env(safe-area-inset-top))]">
      <header>
        <Link href="/" className="-ml-2 inline-block px-2 py-2 text-[14px] font-bold text-muted">← Board</Link>
        <h1 className="display mt-1 text-[38px]">Draft day</h1>
        <p className="mt-1.5 max-w-[56ch] text-[16px] text-muted">Get everyone together. House jobs pop up one at a time and you decide who takes each one.</p>
      </header>

      {saved && (
        <section className={`flex flex-wrap items-center justify-between gap-3 rounded-card p-4 ${DARK}`}>
          <p className="text-[16px] font-bold">You have a draft going: {saved.order.length} of {saved.total} handed out.</p>
          <button type="button" onClick={() => onResume(saved)} className="min-h-11 rounded-btn bg-volt px-5 text-[15px] font-extrabold text-onvolt">Keep going</button>
        </section>
      )}

      <section aria-label="House jobs in this draft">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="display text-[22px]">In this draft</h2>
          {jobs.length > 0 && (
            <button type="button" onClick={() => setOut(out.length ? [] : jobs.map((j) => j.id))} className="min-h-11 px-2 text-[14px] font-bold text-muted">{out.length ? "Check all" : "Uncheck all"}</button>
          )}
        </div>
        <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {jobs.map((j) => {
            const on = !out.includes(j.id);
            return (
              <li key={j.id}>
                <label className={`flex min-h-[68px] cursor-pointer items-center gap-3 rounded-card border border-line bg-card px-3.5 py-2.5 ${on ? "" : "opacity-60"}`}>
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-[12px] bg-soft"><ChoreIcon title={j.title} size={22} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold leading-tight">{j.title}</span>
                    <span className="mt-0.5 block text-[14px] text-muted">{on ? j.when : j.off ? "Not on anyone's list" : `Stays with ${name(j.kid)}`}</span>
                  </span>
                  <input type="checkbox" checked={on} onChange={() => setOut(on ? [...out, j.id] : out.filter((x) => x !== j.id))} className="h-6 w-6 flex-none accent-[var(--wos-inv)]" />
                </label>
              </li>
            );
          })}
          {added.map((a) => (
            <li key={a.id} className="flex min-h-[68px] items-center gap-3 rounded-card border border-line bg-card px-3.5 py-2.5">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-[12px] bg-volt text-onvolt"><ChoreIcon title={a.title} size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold leading-tight">{a.title}</span>
                <span className="mt-0.5 block text-[14px] text-muted">New · {whenLabel(a)}</span>
              </span>
              <button type="button" onClick={() => setAdded(added.filter((x) => x.id !== a.id))} aria-label={`Take out ${a.title}`} className="-mr-1.5 grid h-11 w-11 flex-none place-items-center text-muted"><X size={20} /></button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setAdding(true)} className="mt-2.5 min-h-[52px] w-full rounded-btn border border-ring bg-card text-[16px] font-bold">+ Add a house job</button>
        <p className="mt-3 text-[14px] text-muted">Everyday things like brushing teeth and making beds stay with each kid. To change which jobs are house jobs, a parent can edit them in Daily jobs.</p>
      </section>

      <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-canvas from-70% to-transparent px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-6">
        <button type="button" disabled={!picked.length || !kids.length} onClick={() => onStart(picked, added)} className="min-h-14 w-full rounded-btn bg-volt text-[17px] font-extrabold text-onvolt disabled:opacity-50">
          {picked.length ? `Start the draft · ${picked.length} ${picked.length === 1 ? "job" : "jobs"}` : "Pick at least one job"}
        </button>
      </div>

      {adding && <AddJob had={[...jobs, ...added].map((j) => j.title)} onClose={() => setAdding(false)} onAdd={(j) => { setAdded([...added, j]); setAdding(false); }} />}
    </main>
  );
}

function AddJob({ had, onClose, onAdd }: { had: string[]; onClose: () => void; onAdd: (j: NewJob) => void }) {
  const [title, setTitle] = useState("");
  const [part, setPart] = useState<Part>("evening");
  const [days, setDays] = useState<number[]>(EVERY_DAY);
  const [error, setError] = useState<string | null>(null);
  const onceAWeek = part === "weekly" && !days.length;
  const pickPart = (p: Part) => { setPart(p); if (p === "weekly") setDays([]); else if (!days.length) setDays(EVERY_DAY); };
  const presets: [string, number[]][] = [["Every day", EVERY_DAY], ["School days", SCHOOL_DAYS], ["Weekends", WEEKENDS]];

  return (
    <Sheet title="Add a house job" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return setError("Give the job a name.");
          if (!days.length && part !== "weekly") return setError("Pick at least one day.");
          onAdd({ id: `new:${crypto.randomUUID?.() ?? Date.now()}`, title: title.trim(), part, days: onceAWeek ? null : days });
        }}
      >
        <label className="mt-2 block text-[14px] font-bold">
          Job
          <input value={title} maxLength={80} onChange={(e) => { setError(null); setTitle(e.target.value); }} placeholder="Like Wipe the counters" autoComplete="off" className={`${field} mt-2`} />
        </label>
        <p className="mt-4 text-[14px] font-bold">Ideas</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {JOB_IDEAS.filter((i) => !had.some((h) => h.toLowerCase() === i.title.toLowerCase())).map((i) => (
            <button key={i.title} type="button" aria-pressed={title === i.title} onClick={() => { setError(null); setTitle(i.title); pickPart(i.part); }} className={chip(title === i.title)}>{i.title}</button>
          ))}
        </div>
        <fieldset className="mt-4">
          <legend className="text-[14px] font-bold">When</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {PARTS.map((p) => <button key={p} type="button" aria-pressed={part === p} onClick={() => pickPart(p)} className={chip(part === p)}>{partWord(p)}</button>)}
          </div>
        </fieldset>
        <fieldset className="mt-4">
          <legend className="text-[14px] font-bold">Days</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {presets.map(([label, d]) => <button key={label} type="button" aria-pressed={sameDays(days, d)} onClick={() => setDays(d)} className={chip(sameDays(days, d))}>{label}</button>)}
            {part === "weekly" && <button type="button" aria-pressed={onceAWeek} onClick={() => setDays([])} className={chip(onceAWeek)}>Once a week</button>}
          </div>
          <div className="mt-2.5 flex justify-between">
            {DAY_NAMES.map((n, i) => {
              const on = days.includes(i);
              return (
                <button key={n} type="button" aria-label={n} aria-pressed={on} onClick={() => { setError(null); setDays(on ? days.filter((x) => x !== i) : [...days, i].sort((a, b) => a - b)); }} className={`grid h-11 w-11 place-items-center rounded-full text-[15px] font-extrabold ${on ? "bg-inv text-oninv" : "bg-soft text-muted"}`}>{n[0]}</button>
              );
            })}
          </div>
        </fieldset>
        <p role="alert" className={error ? "mt-3 text-[14px] font-bold text-[#c2410c]" : "sr-only"}>{error}</p>
        <button className="mt-5 min-h-[52px] w-full rounded-btn bg-volt text-[16px] font-extrabold text-onvolt">Put it in the draft</button>
      </form>
    </Sheet>
  );
}

// ---------- The draft itself: one card, every kid ----------
function Table({ kids, cards, deal, update }: { kids: Kid[]; cards: Map<string, Job>; deal: Deal; update: (d: Deal | null) => void }) {
  const card = cards.get(deal.deck[0])!;
  const cardEl = useRef<HTMLDivElement>(null);
  const kidEls = useRef(new Map<string, HTMLElement>());
  const drag = useRef<{ x: number; y: number } | null>(null);
  const flying = useRef(false);
  const [over, setOver] = useState<string | null>(null);
  const [said, setSaid] = useState("");

  const had = kids.find((k) => k.id === card.kid);
  const next = deal.deck.slice(1, 4).map((id) => cards.get(id)!);

  const kidAt = (x: number, y: number) => {
    for (const [id, el] of kidEls.current) {
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return id;
    }
    return null;
  };

  const give = async (kidId: string) => {
    if (flying.current) return;
    flying.current = true;
    const el = cardEl.current;
    const to = kidEls.current.get(kidId)?.getBoundingClientRect();
    if (el && to && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const at = el.getBoundingClientRect();
      // A dragged card scales around the finger, a tapped one around its middle. That point lands on the kid's card.
      const from = drag.current ?? { x: at.left + at.width / 2, y: at.top + at.height / 2 };
      const x = to.left + to.width / 2 - from.x;
      const y = to.top + to.height / 2 - from.y;
      await el
        .animate([{ transform: el.style.transform || "none", opacity: 1 }, { transform: `translate(${x}px, ${y}px) scale(0.25)`, opacity: 0.3 }], { duration: 260, easing: "cubic-bezier(.4,0,.6,1)", fill: "forwards" })
        .finished.catch(() => {});
    }
    drag.current = null;
    flying.current = false;
    setOver(null);
    setSaid(`${card.title} goes to ${kids.find((k) => k.id === kidId)?.name}`);
    update({ ...deal, deck: deal.deck.slice(1), placed: { ...deal.placed, [card.id]: kidId }, order: [...deal.order, card.id] });
  };

  const undo = () => {
    const last = deal.order.at(-1);
    if (!last || flying.current) return;
    const placed = { ...deal.placed };
    delete placed[last];
    setSaid(`${cards.get(last)?.title} is back`);
    update({ ...deal, deck: [last, ...deal.deck], placed, order: deal.order.slice(0, -1) });
  };

  const drop = (keep: boolean) => {
    const el = cardEl.current;
    if (!drag.current) return;
    if (keep && over) return void give(over);
    drag.current = null;
    setOver(null);
    if (el) { el.style.transition = "transform .22s cubic-bezier(.2,.9,.3,1.2)"; el.style.transform = ""; }
  };

  const quiet = "min-h-11 rounded-btn bg-white/12 px-4 text-[15px] font-bold disabled:opacity-40";
  const actions = (
    <>
      <button type="button" onClick={undo} disabled={!deal.order.length} className={quiet}>Undo</button>
      <button type="button" onClick={() => { if (!flying.current) update({ ...deal, deck: [...deal.deck.slice(1), card.id] }); }} disabled={deal.deck.length < 2} className={quiet}>Skip for now</button>
    </>
  );

  return (
    <main className={`fixed inset-0 z-40 overflow-y-auto overscroll-contain ${DARK}`}>
      <div className="mx-auto flex min-h-full max-w-[1240px] flex-col px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(14px,env(safe-area-inset-top))] md:px-7 md:pb-7 md:pt-6">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="display text-[26px] md:text-[36px]">Draft day</h1>
            <p className="hidden text-[17px] text-[#c5d3ce] md:block">Where should this one go?</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="mr-1 whitespace-nowrap text-[15px] font-bold md:text-[17px]">{deal.order.length + 1} of {deal.total}</span>
            <span className="hidden gap-2 md:flex">{actions}</span>
            <Link href="/" aria-label="Close. Your draft is kept." className="grid h-11 w-11 place-items-center rounded-btn bg-white/12"><X size={20} /></Link>
          </div>
        </header>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {Array.from({ length: deal.total }, (_, i) => <i key={i} className={`h-1.5 flex-1 rounded-full ${i < deal.order.length ? "bg-[#d4ff3a]" : i === deal.order.length ? "bg-white" : "bg-white/20"}`} />)}
        </div>

        <div className="relative grid flex-1 place-items-center py-4 md:grid-cols-[1fr_auto_1fr] md:py-6">
          <div className="hidden self-center md:block">
            {had && (
              <div className="inline-block">
                <p className="text-[16px] font-semibold text-[#c5d3ce]">Had it last time</p>
                <button type="button" onClick={() => give(had.id)} aria-label={`Keep it with ${had.name}`} className="mt-2.5 flex min-h-14 items-center gap-2.5 rounded-[18px] bg-white/12 py-2 pl-2 pr-4 text-left">
                  <span className="rounded-full bg-white"><Avatar initials={had.initials} size={44} color={had.color} /></span>
                  <span className="text-[16px] font-bold leading-tight">Keep with<br className="lg:hidden" /> {had.name}</span>
                </button>
              </div>
            )}
          </div>

          {/* The empty spot stays put while the card is in your hand. */}
          <div className="relative rounded-[26px] outline-2 outline-dashed outline-offset-4 outline-white/20">
            <div
              key={card.id}
              ref={cardEl}
              onPointerDown={(e) => {
                if (flying.current || drag.current || (e.pointerType === "mouse" && e.button !== 0)) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const r = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.transformOrigin = `${e.clientX - r.left}px ${e.clientY - r.top}px`;
                e.currentTarget.style.transition = "none";
                drag.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || flying.current) return;
                const dx = e.clientX - d.x;
                const k = kidAt(e.clientX, e.clientY);
                // Over a kid the card shrinks, so you can see whose card you're on.
                e.currentTarget.style.transform = `translate(${dx}px, ${e.clientY - d.y}px) rotate(${Math.max(-8, Math.min(8, dx / 25))}deg) scale(${k ? 0.5 : 1})`;
                if (k !== over) setOver(k);
              }}
              onPointerUp={() => drop(true)}
              onPointerCancel={() => drop(false)}
              className="wos-deal relative z-20 w-[min(66vw,270px)] cursor-grab touch-none select-none rounded-[26px] bg-white p-4 text-center text-[#172320] shadow-[0_24px_60px_#0008] active:cursor-grabbing md:w-[310px] md:p-5"
            >
              <div className="grid h-[84px] place-items-center rounded-[18px] bg-[#d4ff3a] text-[#112524] md:h-[118px]"><ChoreIcon title={card.title} size={64} strokeWidth={1.7} /></div>
              <h2 className="display mt-4 text-[24px] [overflow-wrap:anywhere] md:text-[28px]">{card.title}</h2>
              <p className="mt-1.5 text-[15px] font-semibold text-[#576560] md:text-[16px]">{card.when}</p>
            </div>
          </div>

          <div className="hidden w-full justify-self-end self-center pl-10 md:block md:max-lg:pl-6 lg:max-w-[290px]">
            {next.length > 0 && (
              <>
                <p className="text-[16px] font-semibold text-[#c5d3ce]">Coming up</p>
                <ul className="mt-2.5 flex flex-col gap-3">
                  {next.map((j, i) => <li key={j.id} className="flex items-center gap-2.5 text-[16px] font-bold" style={{ opacity: 1 - i * 0.2 }}><span className="text-[#d4ff3a]"><ChoreIcon title={j.title} size={21} /></span>{j.title}</li>)}
                </ul>
              </>
            )}
          </div>
        </div>

        <p className="mb-2.5 text-center text-[15px] font-bold text-[#dfe8e4] md:hidden">Drag it, or just tap a name{had ? `. ${had.name} had it last.` : ""}</p>
        <div className="grid grid-cols-2 gap-2.5 md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:gap-4">
          {kids.map((k) => {
            const look = THEME_CARD[k.theme ?? "plain"];
            const mine = deal.order.filter((id) => deal.placed[id] === k.id).map((id) => cards.get(id)!);
            const hot = over === k.id;
            return (
              <button
                key={k.id}
                type="button"
                ref={(el) => { if (el) kidEls.current.set(k.id, el); else kidEls.current.delete(k.id); }}
                onClick={() => give(k.id)}
                aria-label={`Give it to ${k.name}. ${mine.length} so far.`}
                className={`relative isolate flex min-w-0 flex-col items-start justify-start overflow-hidden rounded-[18px] p-3 text-left transition-transform md:h-[clamp(230px,38dvh,380px)] md:rounded-[24px] md:p-[18px] ${hot ? "-translate-y-1.5 md:-translate-y-3.5" : ""}`}
                style={{ background: look.bg, boxShadow: hot ? `0 0 0 4px ${look.accent}, 0 0 46px ${look.accent}88` : "0 0 0 1px #ffffff2e" }}
              >
                {k.theme && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={THEME_ART[k.theme]} alt="" aria-hidden className="absolute inset-x-0 bottom-0 -z-10 hidden h-[40%] w-full object-cover object-[right_bottom] [mask-image:linear-gradient(transparent,#000_55%)] md:block" />
                )}
                <span className="flex w-full items-center gap-2.5">
                  <span className="flex-none rounded-full bg-white"><Avatar initials={k.initials} size={40} color={k.color} /></span>
                  <span className="min-w-0">
                    <span className="display block truncate text-[19px] md:text-[25px]">{k.name}</span>
                    <span className="block text-[14px] text-white/80 md:hidden">{mine.length} {mine.length === 1 ? "job" : "jobs"}</span>
                  </span>
                </span>
                <span className="mt-3 hidden w-full flex-col gap-1.5 md:flex">
                  {/* Newest on top, so the last pick is always in view. */}
                  {[...mine].reverse().slice(0, 4).map((j) => (
                    <span key={j.id} className="flex items-center gap-2 text-[15px] font-semibold"><span style={{ color: look.accent }}><ChoreIcon title={j.title} size={18} /></span><span className="line-clamp-2 leading-tight">{j.title}</span></span>
                  ))}
                  {mine.length > 4 && <span className="text-[14px] font-semibold text-white/80">and {mine.length - 4} more</span>}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5 md:hidden">{actions}</div>
        <p role="status" aria-live="polite" className="sr-only">{said}</p>
      </div>
    </main>
  );
}

// ---------- After the last card ----------
function Lineup({ kids, parents, needsPin, cards, deal, update, afterNoon, onStarted }: {
  kids: Kid[]; parents: Grownup[]; needsPin: boolean; cards: Map<string, Job>; deal: Deal; update: (d: Deal | null) => void; afterNoon: boolean; onStarted: (by: Confirm, tomorrow: boolean) => void;
}) {
  const [moving, setMoving] = useState<string | null>(null);
  const [again, setAgain] = useState<number | null>(28);
  const [tomorrow, setTomorrow] = useState(afterNoon);
  const [asking, setAsking] = useState(false);
  const [redo, setRedo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useTransition();

  // Jobs left out of the draft stay where they are, and still show so the whole load is in view.
  const owner = (j: Job) => deal.placed[j.id] ?? (j.off ? null : j.kid);
  const all = [...cards.values()];
  const mover = moving ? cards.get(moving) : null;

  const start = async (by: Confirm): Promise<SaveResult> => {
    const r = await startLineup(
      {
        startsTomorrow: tomorrow,
        againIn: again,
        moves: all.filter((j) => (j.off ? owner(j) : j.kid && owner(j) !== j.kid)).map((j) => ({ id: j.id, person: owner(j)! })),
        added: deal.added.filter((a) => deal.placed[a.id]).map((a) => ({ title: a.title, part: a.part, days: a.days, person: deal.placed[a.id] })),
      },
      by,
    ).catch(() => ({ ok: false as const, reason: "That didn't save. Check your connection and try again." }));
    if (r.ok) onStarted(by, tomorrow);
    return r;
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1000px] flex-col gap-4 px-5 pt-[max(18px,env(safe-area-inset-top))]">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="display text-[30px] md:text-[34px]">The new lineup</h1>
          <p className="mt-1 text-[15px] text-muted">Tap any job to move it.</p>
        </div>
        <button type="button" onClick={() => setRedo(true)} className="min-h-11 flex-none px-2 text-[14px] font-bold text-muted">Start over</button>
      </header>

      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
        {kids.map((k) => {
          const mine = all.filter((j) => owner(j) === k.id);
          return (
            <section key={k.id} aria-label={`${k.name}'s house jobs`} className="rounded-card border border-line bg-card px-4 pb-1 pt-3.5">
              <div className="mb-1.5 flex items-center gap-3">
                <Avatar initials={k.initials} size={38} color={k.color} />
                <h2 className="display min-w-0 flex-1 truncate text-[22px]">{k.name}</h2>
                <span className="text-[14px] text-muted">{mine.length} {mine.length === 1 ? "job" : "jobs"}</span>
              </div>
              {mine.length === 0 && <p className="border-t border-line py-3 text-[15px] text-muted">No house jobs this time.</p>}
              <ul>
                {mine.map((j) => (
                  <li key={j.id} className="border-t border-line">
                    <button type="button" onClick={() => setMoving(j.id)} aria-label={`Move ${j.title}`} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
                      <ChoreIcon title={j.title} size={21} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-bold leading-tight">{j.title}</span>
                        <span className="block text-[14px] text-muted">{j.when}</span>
                      </span>
                      {(j.off || j.kid !== k.id) && <span className="flex-none rounded-full bg-volt px-2.5 py-0.5 text-[13px] font-extrabold text-onvolt">New</span>}
                      <ChevronRight size={18} className="flex-none text-muted" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <fieldset>
          <legend className="text-[15px] font-bold">Starts</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={!tomorrow} onClick={() => setTomorrow(false)} className={chip(!tomorrow)}>Today</button>
            <button type="button" aria-pressed={tomorrow} onClick={() => setTomorrow(true)} className={chip(tomorrow)}>Tomorrow</button>
          </div>
          {tomorrow && <p className="mt-2 text-[14px] text-muted">Jobs that change hands take the rest of today off.</p>}
        </fieldset>
        <fieldset>
          <legend className="text-[15px] font-bold">Remind us to draft again in</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {([["2 weeks", 14], ["4 weeks", 28], ["No reminder", null]] as const).map(([label, n]) => <button key={label} type="button" aria-pressed={again === n} onClick={() => setAgain(n)} className={chip(again === n)}>{label}</button>)}
          </div>
        </fieldset>
      </div>

      <div className="sticky bottom-0 -mx-5 mt-auto bg-gradient-to-t from-canvas from-75% to-transparent px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-6">
        <p role="alert" className={error ? "mb-2 text-center text-[14px] font-bold text-[#c2410c]" : "sr-only"}>{error}</p>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setError(null);
            if (needsPin) return setAsking(true);
            run(async () => { const r = await start(null); if (!r.ok) setError(r.reason); });
          }}
          className="min-h-14 w-full rounded-btn bg-volt text-[17px] font-extrabold text-onvolt disabled:opacity-60"
        >
          {busy ? "Saving" : "Start this lineup"}
        </button>
        <p className="mt-2 text-center text-[14px] text-muted">Starts {tomorrow ? "tomorrow" : "today"}. Nothing changes until you tap this.</p>
      </div>

      {mover && (
        <Sheet title={mover.title} onClose={() => setMoving(null)}>
          <p className="mt-1 text-[15px] text-muted">Who should take it?</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {kids.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={owner(mover) === k.id}
                onClick={() => { update({ ...deal, placed: { ...deal.placed, [mover.id]: k.id }, order: deal.order.includes(mover.id) ? deal.order : [...deal.order, mover.id] }); setMoving(null); }}
                className={`flex min-h-16 min-w-0 items-center gap-3 rounded-[14px] border-2 px-3 text-[17px] font-bold ${owner(mover) === k.id ? "border-ink" : "border-line"}`}
              >
                <Avatar initials={k.initials} size={38} color={k.color} /> <span className="truncate">{k.name}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {redo && (
        <Sheet title="Start the draft over?" onClose={() => setRedo(false)}>
          <p className="mt-1 text-[16px] text-muted">This clears the picks you just made. Everyone&apos;s jobs in the app stay as they are.</p>
          <button type="button" onClick={() => update(null)} className="mt-4 min-h-[52px] w-full rounded-btn bg-inv text-[16px] font-extrabold text-oninv">Start over</button>
          <button type="button" onClick={() => setRedo(false)} className="mt-1.5 min-h-11 w-full text-[15px] font-bold text-muted">Keep these picks</button>
        </Sheet>
      )}
      {asking && (
        <ParentPin
          parents={parents}
          onClose={() => setAsking(false)}
          onPin={async (by) => {
            const r = await start(by);
            if (!r.ok && !("pin" in r)) { setError(r.reason); setAsking(false); }
            return r;
          }}
        />
      )}
    </main>
  );
}
