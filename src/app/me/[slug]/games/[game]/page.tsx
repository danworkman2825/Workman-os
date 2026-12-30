import { notFound, redirect } from "next/navigation";
import { GameHost } from "@/components/games/host";
import { canActFor } from "@/lib/acting";
import { getDay } from "@/lib/board";
import { todayISO } from "@/lib/dates";
import { GAMES, hasGames, type GameId } from "@/lib/games/dinos";
import { hatches } from "@/lib/games/hatches";
import { trailFor } from "@/lib/games/trail";

/** One game, full screen. A finished job opens its own game for one play; once the whole day is done they're all open. */
export default async function PlayGame({ params, searchParams }: PageProps<"/me/[slug]/games/[game]">) {
  const { slug, game } = await params;
  if (!GAMES.some((g) => g.id === game)) notFound();
  const day = await getDay(slug);
  if (!day || !hasGames(day.person)) notFound();
  if (!(await canActFor(day.person.id))) redirect(`/who/${slug}`);
  const mine = (await hatches(day.person.id)) ?? [];
  const today = todayISO();
  const allDone = day.total > 0 && day.done >= day.total;
  const { job } = await searchParams;
  const stop = allDone ? null : trailFor(day.person.id, today, day.items).find((s) => s.id === job && s.done && s.game === game);
  if (!allDone && !stop) redirect(`/me/${slug}`);
  const buddy = mine.find((h) => h.onDate === today)?.dino ?? mine.at(-1)?.dino ?? null;
  return <GameHost game={game as GameId} personId={day.person.id} today={today} backHref={stop ? `/me/${slug}` : `/me/${slug}/games`} ticket={stop?.id ?? null} buddy={buddy} dinos={mine.length} />;
}
