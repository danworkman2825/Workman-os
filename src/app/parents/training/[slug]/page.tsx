import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil } from "lucide-react";
import { SubmitButton } from "@/components/submit-button";
import { Card, InkCard } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { store } from "@/lib/store";
import { DOW, monFirst } from "@/lib/training/customize";
import { removedFor } from "@/lib/training/edit";
import { addDaysISO } from "@/lib/training/engine";
import { athletes } from "@/lib/training/load";
import { flatItems, moveKey } from "@/lib/training/moves";
import type { Block } from "@/lib/training/types";
import { workouts } from "@/lib/training/workouts";
import { restoreWorkout } from "../actions";
import { RemoveButton } from "./remove-button";

type Row = { key: string; title: string; when: string; order: number; minutes: number; blocks: Block[]; edit: string; what: { workoutId: string } | { sessionKey: string } };

/** One kid's workouts in one list, wherever they came from. Each has a pencil and a trash can. */
export default async function KidWorkouts({ params }: PageProps<"/parents/training/[slug]">) {
  const { slug } = await params;
  const [parent, people, all, built, videos] = await Promise.all([currentParent(), store.people(), athletes(), workouts.all(), workouts.videos()]);
  if (!parent) redirect("/parents");
  const kid = people.find((p) => p.slug === slug && p.role !== "parent");
  if (!kid) notFound();
  const a = all.get(kid.id);
  const crew = people.filter((p) => all.has(p.id));
  const hurting = crew.filter((p) => all.get(p.id)!.recent.some((l) => l.body === "pain" && l.onDate >= addDaysISO(todayISO(), -14)));
  const home = `/parents/training/${slug}`;

  const rows: Row[] = a
    ? [
        ...(a.daily ? [a.daily.session] : []).concat(a.week.sessions.filter((s) => !s.own).map((s) => ({ ...s, done: null }))).filter((s) => !s.removed).map((s): Row => {
          const daily = s.key === a.daily?.session.key;
          return { key: s.key, title: s.title, when: daily ? "Every day" : s.dow === undefined ? "Any day" : DOW[s.dow], order: daily ? -1 : monFirst(s.dow ?? 7.5), minutes: s.minutes, blocks: s.blocks, edit: `s=${encodeURIComponent(s.key)}`, what: { sessionKey: s.key } };
        }),
        ...built.filter((w) => w.personId === kid.id && !w.slot && !w.archived).map((w): Row => {
          const days = [...w.days].sort((x, y) => monFirst(x) - monFirst(y));
          return { key: w.id, title: w.title, when: days.length === 7 ? "Every day" : days.length ? days.map((d) => DOW[d]).join(", ") : "Any day", order: days.length === 7 ? -1 : days.length ? monFirst(days[0]) : 7.5, minutes: w.minutes, blocks: w.blocks, edit: `w=${w.id}`, what: { workoutId: w.id } };
        }),
      ].sort((x, y) => x.order - y.order)
    : [];
  const removed = a ? removedFor(built, kid.id, a.program.key) : [];

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-24 pt-[max(22px,env(safe-area-inset-top))]">
      <header>
        <div className="flex items-center justify-between">
          <Link href="/parents" className="-ml-2 inline-block px-2 py-2.5 text-[14px] font-bold text-muted">← Parents</Link>
          <Link href="/parents/training/progress" className="-mr-2 inline-block px-2 py-2.5 text-[14px] font-bold underline underline-offset-4">How it&apos;s going</Link>
        </div>
        <h1 className="display mt-1 text-[32px]">Kids&apos; workouts</h1>
        {crew.length > 1 && (
          <nav className="mt-3 flex flex-wrap gap-2" aria-label="Kids">
            {crew.map((p) => <Link key={p.id} href={`/parents/training/${p.slug}`} aria-current={p.id === kid.id ? "page" : undefined} className={`grid min-h-11 place-items-center rounded-full border px-4 text-[15px] font-bold ${p.id === kid.id ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`}>{p.displayName}</Link>)}
          </nav>
        )}
      </header>

      {hurting.length > 0 && (
        <Link href="/parents/training/progress"><InkCard className="p-4 text-[15px] font-bold">Check in: {hurting.map((p) => p.displayName).join(" and ")} said something hurts.</InkCard></Link>
      )}

      {!a ? (
        <Card className="p-5 text-[15px]">
          {kid.displayName} doesn&apos;t have a training plan yet. <Link href="/parents/training/progress" className="font-bold underline underline-offset-4">Pick one first</Link>, then add workouts here.
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-2.5">
            {rows.map((r) => {
              const items = flatItems(r);
              const n = items.filter((i) => videos[moveKey(i.name)]).length;
              return (
                <li key={r.key}>
                  <Card className="flex flex-wrap items-center gap-x-2.5 gap-y-3 py-3 pl-4 pr-3">
                    <Link href={`${home}/edit?${r.edit}`} aria-label={`Edit ${r.title}, ${r.when}`} className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-bold text-muted">{r.when}</span>
                        <span className="block text-[18px] font-extrabold leading-snug">{r.title}</span>
                        <span className="block text-[13px] text-muted">{r.minutes} min · {items.length} {items.length === 1 ? "move" : "moves"}{n ? ` · ${n} ${n === 1 ? "video" : "videos"}` : ""}</span>
                      </span>
                      <span className="grid h-11 w-11 flex-none place-items-center rounded-full border border-ring"><Pencil size={18} /></span>
                    </Link>
                    <RemoveButton personId={kid.id} title={r.title} what={r.what} />
                  </Card>
                </li>
              );
            })}
          </ul>
          {rows.length === 0 && <Card className="p-5 text-[15px] text-muted">No workouts right now. Add one, or bring one back below.</Card>}
          <Link href={`${home}/edit`} className="grid min-h-[54px] place-items-center rounded-btn bg-volt text-[16px] font-extrabold text-onvolt">+ Add a workout</Link>
          {removed.length > 0 && (
            <details className="rounded-card border border-line bg-card px-4 py-2">
              <summary className="min-h-11 cursor-pointer text-[15px] font-bold leading-[44px]">Removed workouts ({removed.length})</summary>
              <ul>
                {removed.map((w) => (
                  <li key={w.id} className="flex items-center gap-3 border-t border-line py-2.5">
                    <p className="min-w-0 flex-1 text-[16px] font-bold">{w.title}</p>
                    <form action={restoreWorkout.bind(null, w.id)}><SubmitButton pending="…" className="min-h-11 rounded-full border border-ring px-4 text-[14px] font-extrabold">Bring back</SubmitButton></form>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </main>
  );
}
