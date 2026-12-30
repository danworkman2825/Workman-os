import { notFound, redirect } from "next/navigation";
import { canActFor } from "@/lib/acting";
import { getDay } from "@/lib/board";
import { todayISO } from "@/lib/dates";
import { hasGames } from "@/lib/games/dinos";
import { store } from "@/lib/store";
import { athleteFor } from "@/lib/training/load";
import { moveKey } from "@/lib/training/moves";
import { trainingToday } from "@/lib/training/today";
import { workouts } from "@/lib/training/workouts";
import { TodayPlayer } from "./today-player";

/** Everything a kid has to train today, one move at a time. */
export default async function TodayPage({ params, searchParams }: PageProps<"/train/[slug]/today">) {
  const { slug } = await params;
  const { part } = await searchParams;
  const person = (await store.people()).find((p) => p.slug === slug);
  if (!person) notFound();
  const [allowed, a, day, videos, me] = await Promise.all([canActFor(person.id), athleteFor(person.id), getDay(slug), workouts.videos(), store.me()]);
  if (!allowed) redirect(`/who/${slug}`);
  const today = day && trainingToday(a, day.items);
  if (!today) redirect(`/train/${slug}`);
  const from = today.parts[Number(part)] ?? null;

  return (
    <TodayPlayer
      personId={person.id}
      slug={slug}
      home={hasGames(person) ? `/me/${slug}` : `/train/${slug}`}
      date={todayISO()}
      session={today.session}
      parts={today.parts.map(({ title, keys, done, sessionKey }) => ({ title, keys, done, logged: Boolean(sessionKey) }))}
      doneKeys={today.doneKeys}
      startKey={from?.keys[0] ?? null}
      metrics={today.metrics}
      bests={Object.fromEntries((a?.bests ?? []).map((b) => [b.metric.key, b.best]))}
      videos={videos}
      followAlong={Boolean(a?.program.followAlong)}
      editLinks={
        me?.role === "parent"
          ? Object.fromEntries(today.parts.flatMap((p) => (p.sessionKey ? p.blocks.flatMap((b) => b.items.map((i) => [moveKey(i.name), `/parents/training/${slug}/edit?s=${encodeURIComponent(p.sessionKey!)}`])) : [])))
          : {}
      }
    />
  );
}
