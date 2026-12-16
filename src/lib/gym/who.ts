import "server-only";
import { cookies } from "next/headers";
import { actingAs } from "../acting";
import { isDemo, store } from "../store";
import type { Person } from "../types";

export const GYM_AS = "wos-gym-as";

/** Gym is for Dad and Mom (and anyone else signed in on their own phone). */
export async function gymPeople(): Promise<{ me: Person | null; partner: Person | null; people: Person[] }> {
  const people = await store.people();
  let me = await store.me();
  if (!me) {
    // Kitchen iPad after a parent PIN, or demo mode with the Dad/Mom switch.
    const acting = await actingAs();
    const pick = (await cookies()).get(GYM_AS)?.value;
    me = people.find((p) => p.id === acting && p.role === "parent") ?? (isDemo ? people.find((p) => p.slug === (pick ?? "dad")) ?? null : null);
  }
  const parents = people.filter((p) => p.role === "parent");
  const partner = me?.role === "parent" ? parents.find((p) => p.id !== me!.id) ?? null : null;
  return { me, partner, people };
}

/** Best guess at race category from the family role; editable in the plan settings. */
export function sexHint(p: Person): "m" | "f" {
  return /mom|sensi|mother/i.test(`${p.slug} ${p.displayName}`) ? "f" : "m";
}
