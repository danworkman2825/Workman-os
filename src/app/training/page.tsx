import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/ui";
import { actingAs } from "@/lib/acting";
import { store } from "@/lib/store";
import { athletes } from "@/lib/training/load";

/** Nav entry: phones go straight to their own plan, parents to the overview, the kitchen picks a kid. */
export default async function Training() {
  const [me, acting, people, all] = await Promise.all([store.me(), actingAs(), store.people(), athletes()]);
  if (me?.role === "parent") redirect("/parents/training");
  const self = me ?? people.find((p) => p.id === acting) ?? null;
  if (self?.role === "parent") redirect("/parents/training");
  if (self && all.has(self.id)) redirect(`/train/${self.slug}`);

  const crew = people.filter((p) => all.has(p.id));
  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
      <h1 className="display text-[40px]">Training</h1>
      <p className="-mt-2 text-sm font-semibold text-muted">Tap your card to start today&apos;s session.</p>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {crew.map((p) => {
          const a = all.get(p.id)!;
          const today = a.doneToday.length > 0;
          return (
            <Link key={p.id} href={`/train/${p.slug}`} className="flex flex-col gap-3 rounded-card border border-line bg-card p-4 transition active:scale-[0.98]">
              <Avatar initials={p.initials} size={40} done={a.doneThisWeek === a.sessions.length} />
              <div>
                <p className="text-base font-extrabold">{p.displayName}</p>
                <p className="text-[13px] font-bold">{a.program.title}</p>
                <p className="line-clamp-1 text-xs text-muted">
                  {today ? `${a.doneToday[0].title} done` : a.next ? `Next: ${a.next.title}` : "Week done"}
                </p>
              </div>
              <div className="flex gap-1" aria-hidden>
                {a.sessions.map((s) => (
                  <i key={s.key} className={`h-[5px] flex-1 rounded-[3px] ${s.done ? "bg-ink" : "bg-ring"}`} />
                ))}
              </div>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
