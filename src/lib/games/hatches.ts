import "server-only";
import { todayISO } from "../dates";
import { hasSupabase, supabaseServer } from "../supabase";
import type { Person } from "../types";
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

/** Today's egg hatches once the day is done (see lib/day-done.ts, which checks that first). Never undone. */
export async function hatchToday(person: Person) {
  if (!hasGames(person)) return;
  const personId = person.id;
  const today = todayISO();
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
