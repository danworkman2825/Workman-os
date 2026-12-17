import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { Avatar } from "@/components/ui";
import { prizes } from "@/lib/prizes";
import { store } from "@/lib/store";

/** Kitchen iPad: everyone's points. Tap your name, enter your PIN, shop. */
export default async function Prizes() {
  await requireFeature("prizes");
  const [people, balances, list] = await Promise.all([store.people(), prizes.balances(), prizes.prizes()]);
  const kids = people.filter((p) => p.role !== "parent");
  const cheapest = list.length ? Math.min(...list.map((z) => z.cost)) : null;
  return (
    <main className="mx-auto flex max-w-[1080px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))] md:px-8">
      <header>
        <p className="eyebrow">Prize store</p>
        <h1 className="display mt-1 text-[40px] md:text-[52px]">Spend your points</h1>
        <p className="mt-2 text-[15px] font-semibold text-muted">Points come from gigs and finished goals. Tap your name to shop.</p>
      </header>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {kids.map((k) => {
          const b = balances.get(k.id) ?? { points: 0, held: 0 };
          const free = b.points - b.held;
          return (
            <li key={k.id}>
              <Link href={`/who/${k.slug}?next=/me/${k.slug}/prizes`} className="flex items-center gap-3 rounded-card border border-line bg-card p-4">
                <Avatar initials={k.initials} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="display text-[24px]">{k.displayName}</p>
                  <p className="text-[12px] font-bold uppercase tracking-wide text-muted">
                    {cheapest !== null && free >= cheapest ? "Can shop now" : "Keep earning"}
                  </p>
                </div>
                <p className="display text-[32px]">{free}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
