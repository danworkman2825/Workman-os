import { notFound, redirect } from "next/navigation";
import { canActFor } from "@/lib/acting";
import { store } from "@/lib/store";
import { sessionByKey } from "@/lib/training/engine";
import { athleteFor } from "@/lib/training/load";
import { training } from "@/lib/training/store";
import { workouts } from "@/lib/training/workouts";
import { Player } from "./player";

export default async function SessionPage({ params }: PageProps<"/train/[slug]/[session]">) {
  const { slug, session: key } = await params;
  const person = (await store.people()).find((p) => p.slug === slug);
  if (!person) notFound();
  const [allowed, a, logs, allMarks, videos, me] = await Promise.all([canActFor(person.id), athleteFor(person.id), training.logs(), training.marks(), workouts.videos(), store.me()]);
  if (!allowed) redirect(`/who/${slug}`);
  if (!a) redirect(`/train/${slug}`);
  const hit = sessionByKey(a.program, key, a.plan.startedOn);
  if (!hit) notFound();
  const tested = new Set(hit.session.blocks.flatMap((b) => b.items.map((i) => i.test)).filter(Boolean));
  const done = logs.find((l) => l.planId === a.plan.id && l.sessionKey === key) ?? null;
  const marks = done ? allMarks.filter((m) => m.personId === person.id && m.sessionKey === key) : [];

  return (
    <Player
      personId={person.id}
      slug={slug}
      name={person.displayName}
      session={hit.session}
      weekLabel={`Week ${hit.week.n} · ${hit.week.phase}${hit.week.easy ? " · Light week" : ""}`}
      scale={a.program.effortScale}
      metrics={a.program.metrics.filter((m) => tested.has(m.key))}
      bests={Object.fromEntries(a.bests.map((b) => [b.metric.key, b.best]))}
      videos={videos}
      followAlong={Boolean(a.program.followAlong)}
      editBase={me?.role === "parent" ? `/parents/training/${slug}/edit?s=${encodeURIComponent(key)}` : undefined}
      done={done ? { onDate: done.onDate, effort: done.effort, body: done.body, minutes: done.minutes, note: done.note, marks: Object.fromEntries(marks.map((m) => [m.metricKey, m.value])) } : null}
    />
  );
}
