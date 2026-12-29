import { notFound, redirect } from "next/navigation";
import { colorFor } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { store } from "@/lib/store";
import { ownIdOf } from "@/lib/training/customize";
import { sessionByKey } from "@/lib/training/engine";
import { athletes } from "@/lib/training/load";
import { moveKey } from "@/lib/training/moves";
import { PROGRAMS } from "@/lib/training/programs";
import type { Item } from "@/lib/training/types";
import { workouts } from "@/lib/training/workouts";
import { Builder, type Start } from "./builder";

/** Build a new workout, or change one: ?w= is one a parent built, ?s= is one from the plan. */
export default async function EditWorkout({ params, searchParams }: PageProps<"/parents/training/[slug]/edit">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const [parent, people, all, built, videos] = await Promise.all([currentParent(), store.people(), athletes(), workouts.all(), workouts.videos()]);
  if (!parent) redirect("/parents");
  const kid = people.find((p) => p.slug === slug && p.role !== "parent");
  const a = kid && all.get(kid.id);
  if (!kid) notFound();
  if (!a) redirect(`/parents/training/${slug}`);

  const s = typeof sp.s === "string" ? sp.s : null;
  const w = typeof sp.w === "string" ? sp.w : s && ownIdOf(s);
  let start: Start = { mode: "new", title: "", focus: "", minutes: 15, days: [], blocks: [] };
  if (w) {
    const x = built.find((b) => b.id === w && b.personId === kid.id && !b.slot);
    if (!x) notFound();
    start = { mode: "own", workoutId: x.id, title: x.title, focus: x.focus, minutes: x.minutes, days: x.days, blocks: x.blocks };
  } else if (s) {
    const hit = sessionByKey(a.program, s, a.plan.startedOn);
    if (!hit) notFound();
    start = { mode: "plan", sessionKey: s, edited: Boolean(hit.session.edited), daily: Boolean(a.daily && s === a.daily.session.key), title: hit.session.title, focus: hit.session.focus, minutes: hit.session.minutes, days: hit.session.dow === undefined ? [] : [hit.session.dow], blocks: hit.session.blocks };
  }

  // Every move the family already has, to pick from instead of typing it again.
  const known = new Map<string, Item>();
  const add = (i: Item) => known.has(moveKey(i.name)) || known.set(moveKey(i.name), i);
  for (const x of built) x.blocks.forEach((b) => b.items.forEach(add));
  for (const p of [a.program, ...PROGRAMS]) {
    for (const wk of p.weeks) wk.sessions.forEach((x) => x.blocks.forEach((b) => b.items.forEach(add)));
    for (const n of [1, 5, 9]) p.daily?.(n).blocks.forEach((b) => b.items.forEach(add));
  }

  const kids = people.filter((p) => all.has(p.id)).map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, color: colorFor(p.id, people) }));
  return <Builder key={s ?? w ?? "new"} kid={{ id: kid.id, name: kid.displayName, slug }} kids={kids} start={start} videos={videos} known={[...known.values()].map(({ name, dose, cue, rest, kind }) => ({ name, dose, cue, rest, kind }))} />;
}
