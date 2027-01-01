import { TaskRow } from "@/app/me/[slug]/task-row";
import { Card } from "@/components/ui";
import { isOnceAWeek } from "@/lib/jobs";
import type { PersonDay } from "@/lib/types";

/**
 * A kid's own fitness jobs, checked off one by one. For the pages that don't fold them into one workout:
 * the set-by-set Gym, and a kid with no plan yet. They're off the daily list, but the day still waits for them.
 */
export function FitnessCard({ day, title }: { day: PersonDay | null; title: string }) {
  const items = day?.items.filter((i) => i.fitness && !i.id.startsWith("tr:")) ?? [];
  if (!day || !items.length) return null;
  const today = items.filter((i) => !isOnceAWeek(i));
  const done = today.filter((i) => i.done).length;
  return (
    <Card className="px-4 pb-1 pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="display text-[22px]">{title}</h2>
        {today.length > 0 && <span className="text-[14px] font-bold text-muted">{done} of {today.length} done</span>}
      </div>
      <ul className="mt-1">
        {items.map((i) => (
          <TaskRow key={i.id} id={i.id} title={isOnceAWeek(i) ? `${i.title} (any day this week)` : i.title} done={i.done} points={i.points} />
        ))}
      </ul>
    </Card>
  );
}
