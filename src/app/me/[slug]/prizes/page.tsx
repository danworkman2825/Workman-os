import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { prizes } from "@/lib/prizes";
import { store } from "@/lib/store";
import { AskButton } from "./ask-button";

export default async function PrizeStore({ params }: PageProps<"/me/[slug]/prizes">) {
  await requireFeature("prizes");
  const { slug } = await params;
  const me = (await store.people()).find((p) => p.slug === slug);
  if (!me) notFound();
  if (!(await canActFor(me.id))) redirect(`/who/${slug}?next=/me/${slug}/prizes`);
  const [list, balances, asks] = await Promise.all([prizes.prizes(), prizes.balances(), prizes.asks()]);
  const bal = balances.get(me.id) ?? { points: 0, held: 0 };
  const free = bal.points - bal.held;
  const mine = list.filter((z) => !z.forPerson || z.forPerson === me.id);
  const waiting = asks.filter((a) => a.personId === me.id && a.status === "asked");
  const answered = asks.filter((a) => a.personId === me.id && a.status !== "asked").slice(0, 3);

  return (
    <main className="mx-auto flex max-w-[1180px] flex-col gap-5 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))] md:px-10">
      <Link href={`/me/${slug}`} className="eyebrow">← My day</Link>
      <header className="flex flex-wrap items-center gap-4">
        <Avatar initials={me.initials} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="display text-[36px] md:text-[44px]">{me.displayName}&apos;s prize store</h1>
          <p className="mt-1 text-[15px] font-medium text-muted">Points come from gigs and finished goals. Spend them on fun stuff.</p>
        </div>
        <div className="rounded-card bg-volt px-5 py-3 text-right text-onvolt">
          <p className="text-[12px] font-extrabold uppercase tracking-[0.14em]">Points</p>
          <p className="display text-[48px]">{free}</p>
        </div>
      </header>

      {(waiting.length > 0 || answered.length > 0) && (
        <section className="rounded-card border border-line bg-card px-4 py-3 text-[14px]">
          {waiting.map((a) => (
            <p key={a.id}><b>{a.title}</b>: waiting on Mom or Dad ({a.cost} pts set aside)</p>
          ))}
          {answered.map((a) => (
            <p key={a.id} className="text-muted"><b className="text-ink">{a.title}</b>: {a.status === "yes" ? "they said yes" : "not today, points are back"}</p>
          ))}
        </section>
      )}

      {mine.length === 0 ? (
        <p className="text-muted">No prizes on the shelf yet. Mom and Dad add them from their phones.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3.5 md:grid-cols-4">
          {mine.map((z) => {
            const can = z.cost <= free;
            return (
              <li key={z.id} className={`flex flex-col gap-2.5 rounded-card border border-line bg-card p-4 ${can ? "" : "opacity-60"}`}>
                <p className="display text-[30px]">{z.cost}<span className="text-[14px]"> pts</span></p>
                <p className="flex-1 text-[15px] font-bold leading-snug">{z.title}</p>
                {can ? (
                  <AskButton prizeId={z.id} personId={me.id} />
                ) : (
                  <p className="flex h-12 items-center text-[13px] font-bold text-muted">{z.cost - free} more points</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
