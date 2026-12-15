import { notFound, redirect } from "next/navigation";
import { doneForNow } from "@/app/actions";
import { Avatar, Ring } from "@/components/ui";
import { actingAs } from "@/lib/acting";
import { currentPart, getDay } from "@/lib/board";
import { PART_LABEL, type Part } from "@/lib/types";
import { MoodTap } from "./mood-tap";
import { TaskRow } from "./task-row";

const ORDER: Part[] = ["morning", "afternoon", "evening", "weekly"];

export default async function MyDay({ params }: PageProps<"/me/[slug]">) {
  const { slug } = await params;
  const day = await getDay(slug);
  if (!day) notFound();
  if ((await actingAs()) !== day.person.id) redirect(`/who/${slug}`);
  const now = currentPart();
  const groups = ORDER.map((part) => ({ part, items: day.items.filter((i) => i.part === part) })).filter((g) => g.items.length);
  const closed = day.total > 0 && day.done === day.total;

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-5 px-5 pb-10 pt-[max(20px,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar initials={day.person.initials} size={48} done={closed} />
          <div>
            <p className="eyebrow">Today</p>
            <h1 className="display text-[32px]">{day.person.displayName}</h1>
          </div>
        </div>
        <div className="relative grid place-items-center">
          <Ring done={day.done} total={day.total} size={84} stroke={8} />
          <span className="absolute text-base font-extrabold">
            {day.done}/{day.total}
          </span>
        </div>
      </header>

      {closed && (
        <div className="rounded-card bg-inv p-5 text-oninv">
          <p className="display text-[28px]">Ring closed.</p>
          <p className="mt-1 text-sm font-medium opacity-80">You did what you said you&apos;d do. That&apos;s character.</p>
        </div>
      )}

      <MoodTap personId={day.person.id} current={day.mood} />

      {groups.map(({ part, items }) => (
        <section key={part} className="rounded-card border border-line bg-card p-4">
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h2 className="display text-[20px]">{PART_LABEL[part]}</h2>
            {part === now && <span className="rounded-[6px] bg-volt px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-onvolt">Now</span>}
          </div>
          <ul className="flex flex-col">
            {items.map((i) => (
              <TaskRow key={i.id} id={i.id} title={i.title} pillar={i.pillar} done={i.done} />
            ))}
          </ul>
        </section>
      ))}

      <form action={doneForNow} className="mt-2">
        <button className="w-full rounded-btn bg-inv py-4 text-base font-black uppercase italic text-oninv">Done for now</button>
      </form>
    </main>
  );
}
