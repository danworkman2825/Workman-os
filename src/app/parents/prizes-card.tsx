import { addPrize, answerPrize, givePoints, removePrize, resetPin } from "@/app/prize-actions";
import { Avatar, Card } from "@/components/ui";
import { prizes } from "@/lib/prizes";
import type { Person } from "@/lib/types";

const field = "rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold min-w-0";

/** Parents' phone: prize asks waiting on a yes, points for everyone, the store's shelf. */
export const loadPrizesCard = () => Promise.all([prizes.prizes(), prizes.balances(), prizes.asks()]);

/** Pass `data` from loadPrizesCard() started at the top of the page so it loads alongside everything else. */
export async function PrizesCard({ people, data }: { people: Person[]; data?: ReturnType<typeof loadPrizesCard> }) {
  const [list, balances, asks] = await (data ?? loadPrizesCard());
  const kids = people.filter((p) => p.role !== "parent");
  const name = (id: string) => people.find((p) => p.id === id)?.displayName ?? "Someone";
  const open = asks.filter((a) => a.status === "asked");
  const recent = asks.filter((a) => a.status !== "asked").slice(0, 4);

  return (
    <Card className="p-4">
      <div id="prizes" className="flex items-baseline justify-between">
        <p className="eyebrow">Prize store</p>
        <a href="/prizes" className="text-xs font-bold uppercase text-muted">Open store</a>
      </div>

      {open.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {open.map((a) => {
            const kid = people.find((p) => p.id === a.personId);
            return (
              <li key={a.id} className="rounded-card border border-ink p-3">
                <div className="flex items-center gap-3">
                  <Avatar initials={kid?.initials ?? "?"} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-extrabold">{name(a.personId)} wants a prize</p>
                    <p className="text-[13px] text-muted">
                      {a.title} · has {balances.get(a.personId)?.points ?? 0} pts
                    </p>
                  </div>
                  <span className="text-[15px] font-extrabold">{a.cost} pts</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <form action={answerPrize.bind(null, a.id, false)}>
                    <button className="h-11 w-full rounded-btn border border-line text-[13px] font-extrabold uppercase">Not today</button>
                  </form>
                  <form action={answerPrize.bind(null, a.id, true)}>
                    <button className="h-11 w-full rounded-btn bg-inv text-[13px] font-extrabold uppercase text-oninv">Say yes</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ul className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-5">
        {kids.map((k) => (
          <li key={k.id} className="rounded-btn bg-soft px-2 py-2 text-center">
            <p className="text-[12px] font-bold">{k.displayName}</p>
            <p className="display text-[22px]">{balances.get(k.id)?.points ?? 0}</p>
            <p className="text-[10px] font-bold uppercase text-muted">pts</p>
          </li>
        ))}
      </ul>

      <form action={givePoints} className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3 md:grid-cols-5">
        <select name="personId" required className={field} aria-label="Who">
          {kids.map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
        </select>
        <input name="points" required inputMode="numeric" placeholder="Points" className={field} />
        <input name="reason" placeholder="Finished the Juggle 50 goal" className={`${field} col-span-2`} />
        <button className="col-span-2 rounded-btn bg-inv px-4 py-2.5 text-sm font-extrabold uppercase text-oninv md:col-span-1">Give points</button>
      </form>

      <details className="mt-3 border-t border-line pt-3">
        <summary className="cursor-pointer text-sm font-extrabold">Prizes on the shelf ({list.length})</summary>
        <ul className="mt-1">
          {list.map((z) => (
            <li key={z.id} className="flex items-center gap-3 border-t border-line py-2 first:border-0">
              <span className="w-14 font-extrabold">{z.cost} pts</span>
              <span className="min-w-0 flex-1 text-sm font-bold">
                {z.title}
                {z.forPerson && <span className="font-semibold text-muted"> · {name(z.forPerson)} only</span>}
              </span>
              <form action={removePrize.bind(null, z.id)}>
                <button className="text-xs font-bold uppercase text-muted" aria-label={`Remove ${z.title}`}>Remove</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addPrize} className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-5">
          <input name="title" required maxLength={80} placeholder="New prize" className={`${field} col-span-2`} />
          <input name="cost" required inputMode="numeric" placeholder="Points" className={field} />
          <select name="forPerson" className={field} aria-label="For">
            <option value="">Anyone</option>
            {kids.map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
          </select>
          <button className="col-span-2 rounded-btn bg-inv px-4 py-2.5 text-sm font-extrabold uppercase text-oninv md:col-span-1">Add prize</button>
        </form>
      </details>

      {recent.length > 0 && (
        <p className="mt-3 text-xs text-muted">
          Lately: {recent.map((a) => `${name(a.personId)}, ${a.title} (${a.status === "yes" ? "yes" : "not today"})`).join(" · ")}
        </p>
      )}
    </Card>
  );
}

/** Reset a kid's kitchen PIN (they can also change their own from their screen). */
export function PinsCard({ people }: { people: Person[] }) {
  const kids = people.filter((p) => p.hasPin && p.role !== "parent");
  return (
    <Card className="p-4">
      <p className="eyebrow">Kitchen PINs</p>
      <p className="mt-1 text-xs text-muted">Kids can change their own PIN from their screen. Forgot it? Set a new one here.</p>
      <form action={resetPin} className="mt-2 grid grid-cols-3 gap-2">
        <select name="personId" required className={field} aria-label="Who">
          {kids.map((k) => <option key={k.id} value={k.id}>{k.displayName}</option>)}
        </select>
        <input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="4 digits" className={field} />
        <button className="rounded-btn bg-inv px-3 py-2.5 text-sm font-extrabold uppercase text-oninv">Set PIN</button>
      </form>
    </Card>
  );
}
