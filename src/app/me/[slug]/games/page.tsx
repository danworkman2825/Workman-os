import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { canActFor } from "@/lib/acting";
import { getDay } from "@/lib/board";
import { todayISO } from "@/lib/dates";
import { hasGames, hatchOrder } from "@/lib/games/dinos";
import { hatches } from "@/lib/games/hatches";
import { Valley } from "./valley";

/** Dino Valley: every dinosaur hatched so far, and the way into the games once today's jobs are done. */
export default async function DinoValley({ params }: PageProps<"/me/[slug]/games">) {
  const { slug } = await params;
  const day = await getDay(slug);
  if (!day || !hasGames(day.person)) notFound();
  if (!(await canActFor(day.person.id))) redirect(`/who/${slug}`);
  const mine = await hatches(day.person.id);
  if (!mine) notFound();
  const today = todayISO();
  const left = day.total - day.done;
  const todays = mine.find((h) => h.onDate === today)?.dino ?? null;
  const have = new Set(mine.map((h) => h.dino.id));
  const slots = hatchOrder(day.person.id).map((dino) => ({ dino, home: have.has(dino.id), isNew: todays?.id === dino.id }));

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-5 px-4 pb-10 pt-[max(20px,env(safe-area-inset-top))] md:max-w-[1180px] md:px-8">
      <header className="flex items-center gap-3">
        <Link href={`/me/${slug}`} aria-label="Back to my day" className="grid h-14 w-14 flex-none place-items-center rounded-[18px] border border-line bg-card">
          <ChevronLeft size={28} strokeWidth={2.6} aria-hidden />
        </Link>
        <h1 className="display text-[28px] md:text-[36px]">Dino Valley</h1>
      </header>
      <Valley personId={day.person.id} today={today} base={`/me/${slug}`} unlocked={day.total > 0 && left === 0} left={left} buddy={todays ?? mine.at(-1)?.dino ?? null} slots={slots} />
    </main>
  );
}
