import { createHash } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { canActFor } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { store } from "@/lib/store";
import { athleteFor } from "@/lib/training/load";
import { moveKey } from "@/lib/training/moves";
import type { Item } from "@/lib/training/types";
import { workouts } from "@/lib/training/workouts";
import { Player } from "../[session]/player";
import { Picker } from "./picker";

/** A kid builds today's workout from moves that are already in their weeks. */
export default async function OwnWorkout({ params, searchParams }: PageProps<"/train/[slug]/own">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const person = (await store.people()).find((p) => p.slug === slug);
  if (!person) notFound();
  const [allowed, a, videos] = await Promise.all([canActFor(person.id), athleteFor(person.id), workouts.videos()]);
  if (!allowed) redirect(`/who/${slug}`);
  if (!a) redirect(`/train/${slug}`);

  const known = new Map<string, Item>();
  const from = [...a.program.weeks.slice(0, Math.max(1, a.weekNo)).reverse().flatMap((w) => w.sessions), ...(a.daily ? [a.daily.session] : [])];
  // Test days and moves that need a grown-up stay in the planned workouts.
  for (const s of from) for (const b of s.blocks) for (const i of b.items) if (!i.test && !i.parent && !known.has(moveKey(i.name))) known.set(moveKey(i.name), i);

  const keys = typeof sp.m === "string" ? sp.m.split(",").filter((k) => known.has(k)).slice(0, 12) : [];
  if (!keys.length) return <Picker slug={slug} videos={videos} moves={[...known].map(([key, i]) => ({ key, name: i.name, dose: i.dose, kind: i.kind }))} />;

  const items = keys.map((k) => known.get(k)!);
  const id = createHash("sha256").update(keys.join()).digest("hex").slice(0, 8);
  return (
    <Player
      personId={person.id}
      slug={slug}
      name={person.displayName}
      session={{ key: `mine-${todayISO()}-${id}`, day: "Today", title: "My own workout", focus: `${items.length} ${items.length === 1 ? "move" : "moves"} you picked.`, minutes: Math.max(5, items.length * 3), blocks: [{ title: "My moves", items }] }}
      weekLabel="Extra"
      scale={a.program.effortScale}
      metrics={[]}
      bests={{}}
      videos={videos}
      followAlong={Boolean(a.program.followAlong)}
      done={null}
    />
  );
}
