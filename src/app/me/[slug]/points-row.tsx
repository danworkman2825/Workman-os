import Link from "next/link";
import { prizes } from "@/lib/prizes";

/** Points and a way into the prize store, under the money cards. */
export const loadPointsRow = () => Promise.all([prizes.balances(), prizes.prizes()]);

/** Pass `data` from loadPointsRow() started at the top of the page so it loads alongside everything else. */
export async function PointsRow({ personId, slug, data }: { personId: string; slug: string; data?: ReturnType<typeof loadPointsRow> }) {
  const [balances, list] = await (data ?? loadPointsRow());
  if (!list.length) return null;
  const b = balances.get(personId) ?? { points: 0, held: 0 };
  const free = b.points - b.held;
  const next = list.filter((z) => z.cost > free).sort((a, c) => a.cost - c.cost)[0];
  const canBuy = list.filter((z) => z.cost <= free).length;
  return (
    <Link href={`/me/${slug}/prizes`} className="flex items-center gap-4 rounded-card border border-line bg-card px-4 py-3">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Points</p>
        <p className="text-xl font-extrabold">{free}</p>
      </div>
      <p className="min-w-0 flex-1 text-[13px] font-semibold text-muted">
        {canBuy ? `${canBuy} prize${canBuy === 1 ? "" : "s"} you can get now` : next ? `${next.cost - free} more for ${next.title}` : "Keep earning"}
      </p>
      <span className="text-[12px] font-extrabold uppercase">Prize store →</span>
    </Link>
  );
}
