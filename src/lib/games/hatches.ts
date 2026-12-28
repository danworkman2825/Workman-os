import "server-only";
import { dueOn, isOnceAWeek } from "@/lib/jobs";
import { todayISO } from "../dates";
import { store } from "../store";
import { hasSupabase, supabaseServer } from "../supabase";
import { dinoFromId, hasGames, hatchOrder, nextDino, type Dino } from "./dinos";

export type Hatch = { dino: Dino; onDate: string };

// Demo mode (no database): kept in server memory, with a few already home so the valley isn't empty.
const g = globalThis as unknown as { __wosHatches?: Map<string, { dino: string; onDate: string }[]> };
const demo = (g.__wosHatches ??= new Map());
function demoList(personId: string) {
  if (!demo.has(personId))
    demo.set(personId, hatchOrder(personId).slice(0, 5).map((d, i) => ({ dino: d.id, onDate: `2026-01-0${i + 1}` })));
  return demo.get(personId)!;
}

/** Every dinosaur this kid has hatched, oldest first. Null until the table exists. */
export async function hatches(personId: string): Promise<Hatch[] | null> {
  let rows: { dino: string; onDate: string }[];
  if (!hasSupabase) rows = demoList(personId);
  else {
    const sb = await supabaseServer();
    const { data, error } = await sb.from("wos_hatches").select("dino, on_date").eq("person_id", personId).order("on_date");
    if (error) return null;
    rows = (data ?? []).map((r) => ({ dino: r.dino as string, onDate: r.on_date as string }));
  }
  return rows.flatMap((r) => {
    const dino = dinoFromId(r.dino);
    return dino ? [{ dino, onDate: r.onDate }] : [];
  });
}

/** Called when a job is checked off: if that was the last one for today, today's egg hatches. Never undone. */
export async function hatchIfDayDone(personId: string) {
  const [people, resp, doneIds] = await Promise.all([store.people(), store.responsibilities(), store.doneIds()]);
  const person = people.find((p) => p.id === personId);
  if (!person || !hasGames(person)) return;
  const today = todayISO();
  // Today's jobs only: set-day jobs count on their own days, once-a-week chores don't count.
  const daily = resp.filter((r) => r.personId === personId && !isOnceAWeek(r) && dueOn(r, today));
  if (!daily.length || !daily.every((r) => doneIds.has(r.id))) return;
  const have = await hatches(personId);
  if (!have || have.some((h) => h.onDate === today)) return;
  const dino = nextDino(personId, have.map((h) => h.dino.id));
  if (!hasSupabase) {
    demoList(personId).push({ dino: dino.id, onDate: today });
    return;
  }
  const sb = await supabaseServer();
  const { data: fam } = await sb.rpc("wos_my_family_id");
  await sb.from("wos_hatches").upsert({ family_id: fam, person_id: personId, on_date: today, dino: dino.id }, { onConflict: "person_id,on_date", ignoreDuplicates: true });
}
