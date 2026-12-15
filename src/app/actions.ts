"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { actingAs, startActingAs, stopActing } from "@/lib/acting";
import { store } from "@/lib/store";
import { MOODS, PILLARS, type Mood, type Part, type Pillar } from "@/lib/types";

async function requireActing(personId: string) {
  const who = await actingAs();
  if (who !== personId) throw new Error("Enter your PIN first.");
  return who;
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
  revalidatePath("/", "layout");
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

// Parents' editor. Phase 1: guarded by the parent's PIN session (acting as Dad or Mom).
async function requireParent() {
  const who = await actingAs();
  const p = (await store.people()).find((x) => x.id === who);
  if (!p || p.role !== "parent") throw new Error("Parents only.");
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
