import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar, Card, colorFor } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { TZ, todayISO } from "@/lib/dates";
import { whenLabel } from "@/lib/jobs";
import { store } from "@/lib/store";
import { BringBack } from "./bring-back";

function removedOn(at: string | null) {
  if (!at) return null;
  const d = new Date(at);
  if (todayISO(d) === todayISO()) return "Removed today";
  return `Removed ${new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric" }).format(d)}`;
}

export default async function RemovedJobs() {
  const [parent, people, jobs] = await Promise.all([currentParent(), store.people(), store.removedResponsibilities()]);
  if (!parent) redirect("/parents");
  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <header>
        <Link href="/parents/jobs" className="-ml-2 inline-block px-2 py-2 text-[14px] font-bold text-muted">← Daily jobs</Link>
        <h1 className="display mt-1 text-[34px]">Removed jobs</h1>
        <p className="mt-1.5 text-[15px] text-muted">
          {jobs.length ? "Nothing here is lost. Bring a job back and it returns with the same kid, time and days." : "Nothing here. Jobs you remove wait on this page in case you want them back."}
        </p>
      </header>
      {jobs.length > 0 && (
        <Card className="px-4 py-1">
          <ul>
            {jobs.map((j) => {
              const kid = people.find((p) => p.id === j.personId);
              return (
                <li key={j.id} className="flex items-center gap-3 border-t border-line py-3 first:border-0">
                  <Avatar initials={kid?.initials ?? "?"} size={36} color={colorFor(j.personId, people)} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[16px] font-bold">{j.title}</p>
                    <p className="text-[14px] text-muted"><span className="sr-only">{kid?.displayName}, </span>{whenLabel(j)}</p>
                    {j.removedAt && <p className="text-[14px] text-muted">{removedOn(j.removedAt)}</p>}
                  </div>
                  <BringBack id={j.id} title={j.title} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </main>
  );
}
