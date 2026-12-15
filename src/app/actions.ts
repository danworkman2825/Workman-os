"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { actingAs, canActFor, currentParent, startActingAs, stopActing } from "@/lib/acting";
import { notify } from "@/lib/push";
import { hasSupabase, supabaseServer } from "@/lib/supabase";
import { store } from "@/lib/store";
import { MOODS, PILLARS, type Mood, type Part, type Pillar } from "@/lib/types";

async function requireActing(personId: string) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  const me = await store.me();
  return (await actingAs()) ?? me?.id ?? personId;
}

export async function enterPin(personId: string, slug: string, pin: string) {
  const ok = await store.verifyPin(personId, pin);
  if (!ok) return { ok: false as const };
  await startActingAs(personId);
  const person = (await store.people()).find((p) => p.id === personId);
  redirect(person?.role === "parent" ? "/parents" : `/me/${slug}`);
}

export async function toggleDone(responsibilityId: string, done: boolean) {
  const r = (await store.responsibilities()).find((x) => x.id === responsibilityId);
  if (!r) throw new Error("Not found");
  const who = await requireActing(r.personId);
  await store.setDone(r, done, who);
  if (done && r.part !== "weekly") await tellParentsIfRingClosed(r.personId);
  revalidatePath("/", "layout");
}

async function tellParentsIfRingClosed(personId: string) {
  const [people, resp, doneIds] = await Promise.all([store.people(), store.responsibilities(), store.doneIds()]);
  const daily = resp.filter((x) => x.personId === personId && x.part !== "weekly");
  if (!daily.length || !daily.every((x) => doneIds.has(x.id))) return;
  const kid = people.find((p) => p.id === personId);
  const parents = people.filter((p) => p.role === "parent").map((p) => p.id);
  if (kid) await notify(parents, { title: `${kid.displayName} closed the ring`, body: "Every job done today. Tell them you noticed.", url: "/" });
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  if (!hasSupabase) return { ok: false as const, reason: "demo" };
  const me = await store.me();
  if (!me) return { ok: false as const, reason: "Sign in on your own phone to get notifications." };
  const sb = await supabaseServer();
  const { data: fam } = await sb.rpc("wos_my_family_id");
  const { error } = await sb.from("wos_push_subscriptions").upsert(
    { family_id: fam, person_id: me.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    { onConflict: "endpoint" },
  );
  if (error) return { ok: false as const, reason: "Couldn't save this device." };
  await notify([me.id], { title: "Notifications are on", body: "You'll hear from Workman on this phone.", url: "/" });
  return { ok: true as const };
}

export async function logMood(personId: string, mood: Mood) {
  if (!MOODS.includes(mood)) throw new Error("Bad mood");
  await requireActing(personId);
  await store.setMood(personId, mood);
  revalidatePath("/", "layout");
}

export async function doneForNow() {
  await stopActing();
  redirect("/");
}

export async function setTheme(theme: "light" | "dark") {
  (await cookies()).set("wos-theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}

// Parents' editor: a parent signed in on their phone, or a parent PIN on the kitchen iPad.
async function requireParent() {
  if (!(await currentParent())) throw new Error("Parents only.");
}

export async function addResponsibility(form: FormData) {
  await requireParent();
  const title = String(form.get("title") ?? "").trim();
  const personId = String(form.get("personId") ?? "");
  const pillar = String(form.get("pillar")) as Pillar;
  const part = String(form.get("part")) as Part;
  if (!title || !personId || !PILLARS.includes(pillar)) return;
  if (!["morning", "afternoon", "evening", "weekly"].includes(part)) return;
  const wd = form.get("weekday");
  await store.addResponsibility({ personId, title, pillar, part, weekday: part === "weekly" && wd ? Number(wd) : null });
  revalidatePath("/", "layout");
}

export async function removeResponsibility(id: string) {
  await requireParent();
  await store.removeResponsibility(id);
  revalidatePath("/", "layout");
}
