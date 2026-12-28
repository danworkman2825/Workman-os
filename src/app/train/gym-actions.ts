"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addDays } from "@/lib/gym/program";
import { gym } from "@/lib/gym/data";
import { todayISO } from "@/lib/dates";
import { store } from "@/lib/store";
import { sessionByKey } from "@/lib/training/engine";
import { gymItems } from "@/lib/training/gym";
import { athleteFor } from "@/lib/training/load";

/** Sets are saved by the person training or a parent. The kitchen iPad can't write them, so it gets the tap-through list. */
async function trainer(slug: string) {
  const [person, me] = await Promise.all([store.people().then((all) => all.find((p) => p.slug === slug)), store.me()]);
  if (!person || !me) return null;
  return me.id === person.id || me.role === "parent" ? person : null;
}

/** Start (or go back to) a workout from the plan. */
export async function startFromPlan(slug: string, sessionKey: string) {
  const person = await trainer(slug);
  if (!person) redirect(`/train/${slug}/${encodeURIComponent(sessionKey)}`);
  const a = await athleteFor(person.id);
  const hit = a && sessionByKey(a.program, sessionKey, a.plan.startedOn);
  if (!hit) redirect(`/train/${slug}`);
  const today = todayISO();
  const open = (await gym.sessions([person.id], addDays(today, -120))).find((s) => s.planKey === sessionKey);
  if (open) redirect(`/gym/s/${open.id}`);
  const id = await gym.start({
    personId: person.id,
    onDate: today,
    planKey: sessionKey,
    title: hit.session.title,
    kind: "strength",
    items: gymItems(hit.session, await gym.history(person.id), hit.week.easy),
  });
  revalidatePath(`/train/${slug}`);
  redirect(`/gym/s/${id}`);
}

export async function startOwnFor(slug: string, form: FormData) {
  const person = await trainer(slug);
  if (!person) redirect(`/train/${slug}/own`);
  const title = String(form.get("title") || "").trim().slice(0, 80) || "Own workout";
  const id = await gym.start({ personId: person.id, onDate: todayISO(), planKey: null, title, kind: "own", items: [] });
  redirect(`/gym/s/${id}`);
}
