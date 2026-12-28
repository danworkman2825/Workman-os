"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { canActFor } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { gym, type NewSet } from "@/lib/gym/data";
import { exercise } from "@/lib/gym/library";
import { dayPlan, mondayOf, type MainLift, type Profile } from "@/lib/gym/program";
import { itemsFor, type SessionItem } from "@/lib/gym/progress";
import { GYM_AS, gymPeople, sexHint } from "@/lib/gym/who";
import { isDemo, store } from "@/lib/store";
import { notify } from "@/lib/push";
import { planKeyOf } from "@/lib/training/gym";
import { athleteFor } from "@/lib/training/load";
import { recordTraining } from "@/lib/training/record";
import { training } from "@/lib/training/store";

async function mine(sessionId: string) {
  const found = await gym.session(sessionId);
  if (!found) throw new Error("Session not found");
  if (!(await canActFor(found.session.personId)) && !isDemo) throw new Error("Not your session");
  return found.session;
}

/** A kid's session belongs to their training plan; a parent's stands on its own. */
async function kidOf(personId: string) {
  const p = (await store.people()).find((x) => x.id === personId);
  return p && p.role !== "parent" ? p : null;
}

async function whoAmI() {
  const { me } = await gymPeople();
  if (!me) throw new Error("Sign in on your phone to train.");
  return me;
}

/** Start (or resume) today's planned session, or a planned session for another day this week. */
export async function startPlanned(dateISO?: string) {
  const me = await whoAmI();
  const date = dateISO ?? todayISO();
  const profile = await gym.profile(me.id, sexHint(me));
  const plan = dayPlan(profile, date);
  const today = todayISO();
  const existing = (await gym.sessions([me.id], today)).find((s) => s.onDate === today && s.planKey === plan.key);
  if (existing) redirect(`/gym/s/${existing.id}`);
  const history = await gym.history(me.id);
  const id = await gym.start({
    personId: me.id,
    onDate: today,
    planKey: plan.key,
    title: plan.title,
    kind: plan.kind,
    items: itemsFor(plan, profile, history),
  });
  revalidatePath("/gym");
  redirect(`/gym/s/${id}`);
}

export async function startOwn(form: FormData) {
  const me = await whoAmI();
  const title = String(form.get("title") || "").trim() || "Own workout";
  const id = await gym.start({ personId: me.id, onDate: todayISO(), planKey: null, title, kind: "own", items: [] });
  redirect(`/gym/s/${id}`);
}

export async function logSet(sessionId: string, set: NewSet) {
  const s = await mine(sessionId);
  const res = await gym.logSet(s, set);
  return res;
}

export async function deleteSet(sessionId: string, exOrder: number, setNo: number) {
  await mine(sessionId);
  await gym.deleteSet(sessionId, exOrder, setNo);
}

export async function updateItems(sessionId: string, items: SessionItem[]) {
  await mine(sessionId);
  await gym.setItems(sessionId, items.map((i) => ({ ...i, rest: i.rest ?? exercise(i.key).rest })));
}

export async function restartClock(sessionId: string) {
  await mine(sessionId);
  await gym.restart(sessionId);
}

export type FinishExtras = { effort: number | null; body: string | null; marks: Record<string, string> };

export async function finishSession(sessionId: string, feel: number | null, notes: string | null, extras?: FinishExtras) {
  const s = await mine(sessionId);
  if (await kidOf(s.personId)) {
    // Counts toward their week, streaks and records, and shows on the parents' training page.
    // Fixing a set the next day doesn't make it a 20-hour workout.
    const earlier = (await athleteFor(s.personId))?.recent.find((l) => l.sessionKey === planKeyOf(s))?.minutes;
    const minutes = earlier ?? Math.round((Date.now() - new Date(s.startedAt).getTime()) / 60000);
    const saved = await recordTraining(
      { personId: s.personId, sessionKey: planKeyOf(s), effort: extras?.effort ?? null, body: extras?.body ?? null, minutes: Math.max(1, minutes), note: notes, marks: extras?.marks ?? {} },
      { onDate: s.onDate, title: s.title },
    );
    if (!saved.ok) throw new Error(saved.error);
    await gym.finish(sessionId, feel, notes?.trim() || null);
    revalidatePath("/", "layout");
    return;
  }
  await gym.finish(sessionId, feel, notes?.trim() || null);
  const { me, partner } = await gymPeople();
  if (partner && me && !isDemo) {
    const mins = Math.max(1, Math.round((Date.now() - new Date(s.startedAt).getTime()) / 60000));
    await notify([partner.id], { title: `${me.displayName} finished ${s.title}`, body: `${mins} minutes in the gym. Your turn.`, url: "/gym" }).catch(() => {});
  }
  revalidatePath("/gym", "layout");
  revalidatePath("/", "layout");
}

export async function reopenSession(sessionId: string) {
  await mine(sessionId);
  await gym.reopen(sessionId);
  revalidatePath("/gym", "layout");
}

export async function discardSession(sessionId: string) {
  const s = await mine(sessionId);
  const kid = await kidOf(s.personId);
  if (kid) {
    const a = await athleteFor(kid.id);
    if (a) await training.undoSession(a.plan.id, planKeyOf(s));
    await gym.remove(sessionId);
    revalidatePath("/", "layout");
    redirect(`/train/${kid.slug}`);
  }
  await gym.remove(sessionId);
  revalidatePath("/gym", "layout");
  redirect("/gym");
}

export async function saveProfile(form: FormData) {
  const me = await whoAmI();
  const cur = await gym.profile(me.id, sexHint(me));
  const num = (k: string) => {
    const v = Number(String(form.get(k) ?? "").replace(/[^\d.]/g, ""));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const time = (k: string) => {
    const raw = String(form.get(k) ?? "").trim();
    if (!raw) return null;
    const parts = raw.split(":").map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return null;
    const s = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0] * 60;
    return s >= 600 && s <= 4800 ? s : null;
  };
  const tm: Profile["tm"] = {};
  for (const k of ["squat", "bench", "deadlift", "press"] as MainLift[]) {
    const v = num(`tm_${k}`);
    if (v) tm[k] = Math.round(v);
  }
  const raceOn = String(form.get("race_on") || "") || null;
  const division = String(form.get("division") || cur.division) as Profile["division"];
  const sex = String(form.get("sex") || cur.sex) as Profile["sex"];
  const startOn = String(form.get("start_on") || "") || cur.startOn;
  await gym.saveProfile({
    personId: me.id,
    sex: sex === "f" ? "f" : "m",
    division: ["open", "pro", "doubles"].includes(division) ? division : "open",
    startOn: mondayOf(startOn),
    raceOn,
    raceName: String(form.get("race_name") || "").trim() || null,
    fiveKs: time("five_k"),
    tm,
  });
  revalidatePath("/gym", "layout");
  redirect("/gym/plan?saved=1");
}

/** Demo mode only: switch between Dad and Mom. */
export async function switchGymPerson(slug: string) {
  (await cookies()).set(GYM_AS, slug, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/gym", "layout");
}
