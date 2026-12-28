import { notFound, redirect } from "next/navigation";
import { GameHost } from "@/components/games/host";
import { canActFor } from "@/lib/acting";
import { getDay } from "@/lib/board";
import { todayISO } from "@/lib/dates";
import { GAMES, hasGames, type GameId } from "@/lib/games/dinos";
import { hatches } from "@/lib/games/hatches";

/** One game, full screen. Games open once today's jobs are all done. */
export default async function PlayGame({ params }: PageProps<"/me/[slug]/games/[game]">) {
  const { slug, game } = await params;
  if (!GAMES.some((g) => g.id === game)) notFound();
  const day = await getDay(slug);
  if (!day || !hasGames(day.person)) notFound();
  if (!(await canActFor(day.person.id))) redirect(`/who/${slug}`);
  if (day.total === 0 || day.done < day.total) redirect(`/me/${slug}/games`);
  const mine = (await hatches(day.person.id)) ?? [];
  const today = todayISO();
  const buddy = mine.find((h) => h.onDate === today)?.dino ?? mine.at(-1)?.dino ?? null;
  return <GameHost game={game as GameId} personId={day.person.id} today={today} backHref={`/me/${slug}/games`} buddy={buddy} dinos={mine.length} />;
}
