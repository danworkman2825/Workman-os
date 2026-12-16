import { checkHomework } from "@/app/homework-actions";
import { Avatar, Card } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { hasHomework, homework, homeworkDone, homeworkReady, isSchoolDay } from "@/lib/homework";
import type { Person } from "@/lib/types";

/** Parents' phone: each school-age kid's homework today, and a "Checked it" tap. */
/** The card's data. The page starts it early so it loads alongside everything else. */
export async function loadHomeworkParents() {
  const today = todayISO();
  const [ready, items, days] = await Promise.all([homeworkReady(), homework.items(today), homework.days(today)]);
  return { ready, today, items, days };
}

export async function HomeworkParents({ people, data }: { people: Person[]; data?: ReturnType<typeof loadHomeworkParents> }) {
  const { ready, today, items, days } = await (data ?? loadHomeworkParents());
  if (!ready) return null;
  const kids = people.filter(hasHomework);
  const school = isSchoolDay();
  const parentName = (id: string | null) => people.find((p) => p.id === id)?.displayName;

  return (
    <Card className="p-4">
      <div id="homework" className="flex items-baseline justify-between">
        <p className="eyebrow">Homework today</p>
        {!school && <span className="text-xs font-bold uppercase text-muted">No school today</span>}
      </div>
      <ul className="mt-1">
        {kids.map((k) => {
          const mine = items.filter((i) => i.personId === k.id);
          const open = mine.filter((i) => !i.done);
          const day = days.find((d) => d.personId === k.id && d.onDate === today);
          const done = homeworkDone(k.id, items, days, today);
          const status = day?.noHomework ? "Says none today" : open.length ? `${open.length} left` : done ? "All done" : "Nothing written down yet";
          return (
            <li key={k.id} className="border-t border-line py-3 first:border-0">
              <div className="flex items-center gap-3">
                <Avatar initials={k.initials} size={36} done={done} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-extrabold">{k.displayName}</p>
                  <p className="text-xs text-muted">{status}</p>
                </div>
                {day?.checkedBy ? (
                  <form action={checkHomework.bind(null, k.id, false)}>
                    <button className="text-xs font-bold uppercase text-muted">Checked by {parentName(day.checkedBy) ?? "you"}</button>
                  </form>
                ) : (
                  <form action={checkHomework.bind(null, k.id, true)}>
                    <button className="h-9 rounded-btn border border-ink px-3 text-[12px] font-extrabold uppercase">Checked it</button>
                  </form>
                )}
              </div>
              {mine.length > 0 && (
                <ul className="ml-12 mt-1.5 text-[13px]">
                  {mine.map((i) => (
                    <li key={i.id} className={i.done ? "text-muted line-through" : "font-semibold"}>
                      {i.subject}{i.detail ? ` · ${i.detail}` : ""}{!i.done && i.onDate < today ? " · from earlier" : ""}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
