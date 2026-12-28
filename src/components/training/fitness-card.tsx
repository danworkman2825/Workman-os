import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { TaskRow } from "@/app/me/[slug]/task-row";
import { Card } from "@/components/ui";
import { isOnceAWeek } from "@/lib/jobs";
import type { PersonDay } from "@/lib/types";

/**
 * What it takes to finish today's training: the planned workout and the kid's own fitness jobs.
 * These come off the daily list, but the day (and games) still wait for them.
 */
export function FitnessCard({ day, workoutHref }: { day: PersonDay | null; workoutHref: string | null }) {
  const items = day?.items.filter((i) => i.fitness) ?? [];
  if (!day || !items.length) return null;
  const today = items.filter((i) => !isOnceAWeek(i));
  const done = today.filter((i) => i.done).length;
  const workout = items.find((i) => i.id.startsWith("tr:"));
  const dayDone = day.total > 0 && day.done === day.total;
  return (
    <Card className="px-4 pb-1 pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-[22px]">Today&apos;s training</h2>
        {today.length > 0 && <span className="text-[14px] font-bold text-muted">{done} of {today.length} done</span>}
      </div>
      <p className="mt-0.5 text-[14px] text-muted">
        {dayDone ? "Jobs and training are done. Nice work!" : done === today.length ? "Training's done. Finish your jobs and the day is yours." : "Video games come after jobs and training."}
      </p>
      <ul className="mt-2 md:grid md:grid-cols-2 md:gap-x-8 md:[&>li]:border-t">
        {workout && (
          <li className="border-t border-line first:border-0">
            <Link href={workoutHref ?? "#"} className="flex min-h-[54px] items-center gap-3 py-2.5">
              <span className={`grid h-7 w-7 flex-none place-items-center rounded-full border-2 ${workout.done ? "border-[var(--wos-done,#1f9e6e)] bg-[var(--wos-done,#1f9e6e)] text-white" : "border-ring"}`} aria-hidden>
                {workout.done && <svg width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              </span>
              <span className={`flex-1 text-[15px] ${workout.done ? "text-muted line-through decoration-1" : "font-semibold"}`}>{workout.title} workout</span>
              {!workout.done && <ChevronRight size={18} className="flex-none text-muted" aria-hidden />}
            </Link>
          </li>
        )}
        {items.filter((i) => i !== workout).map((i) => (
          <TaskRow key={i.id} id={i.id} title={isOnceAWeek(i) ? `${i.title} (any day this week)` : i.title} done={i.done} />
        ))}
      </ul>
    </Card>
  );
}
