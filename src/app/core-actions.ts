"use server";

import { revalidatePath } from "next/cache";
import { currentParent } from "@/lib/acting";
import { family } from "@/lib/family";
import { EXTRAS, setFeature, type Extra } from "@/lib/features";
import { notify } from "@/lib/push";
import { store } from "@/lib/store";
import { dollars, type Bucket, type Split } from "@/lib/types";

async function requireParent() {
  const p = await currentParent();
  if (!p) throw new Error("Parents only.");
  return p;
}
function cents(v: FormDataEntryValue | null) {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
function text(v: FormDataEntryValue | null, max = 80) {
  const t = String(v ?? "").trim().slice(0, max);
  return t.length ? t : null;
}
function pct(v: FormDataEntryValue | null) {
  const n = Math.round(Number(v ?? 0));
  return Number.isFinite(n) ? Math.max(0, Math.min(200, n)) : 0;
}

/** Parent switches a feature outside the core on or off. */
export async function toggleFeature(key: Extra, on: boolean) {
  await requireParent();
  if (!EXTRAS.includes(key)) return;
  await setFeature(key, on);
  revalidatePath("/", "layout");
}

/** One goal per kid: X points (1 per job done) earns a reward. Saving starts the count over. */
export async function savePointsGoal(form: FormData) {
  await requireParent();
  const personId = text(form.get("personId"));
  const reward = text(form.get("reward"));
  const target = Math.round(Number(form.get("points") ?? 0));
  if (!personId || !reward || !(target > 0 && target <= 5000)) return;
  // Replacing a goal: the old one is closed, the new one counts from today.
  const current = (await family.goals()).filter((g) => g.personId === personId);
  for (const g of current) await family.closeGoal(g.id);
  await family.saveGoal({ personId, title: reward, detail: null, targetCents: null, pillar: null, targetPoints: target, reward });
  revalidatePath("/", "layout");
}

/** Reward given: the goal leaves the screens and the parent sets the next one. */
export async function goalReached(id: string) {
  await requireParent();
  await family.closeGoal(id);
  revalidatePath("/", "layout");
}

/** Paycheck from a real job. Leo logs his own on his phone; parents can log it too. */
export async function logPaycheck(form: FormData) {
  const me = await store.me();
  const personId = text(form.get("personId"));
  const amount = cents(form.get("amount"));
  if (!me || !personId || amount <= 0) return;
  if (me.id !== personId && me.role !== "parent") throw new Error("Log your own paycheck on your phone.");
  const note = text(form.get("note")) ?? "Paycheck";
  await family.logPaycheck(personId, amount, note);
  if (me.id === personId) {
    const parents = (await store.people()).filter((p) => p.role === "parent").map((p) => p.id);
    await notify(parents, { title: `${me.displayName} logged a paycheck`, body: `${dollars(amount)} into the jars. Your My Stuff match is in too.`, url: "/parents/manage#money" }).catch(() => {});
  }
  revalidatePath("/", "layout");
}

/** Parent pays for something out of a kid's jar, like a soccer fee from My Stuff. */
export async function takeOut(form: FormData) {
  await requireParent();
  const personId = text(form.get("personId"));
  const bucket = String(form.get("bucket")) as Bucket;
  const amount = cents(form.get("amount"));
  const note = text(form.get("note"));
  if (!personId || !["fun", "save", "stuff"].includes(bucket) || amount <= 0 || !note) return;
  await family.takeOut(personId, bucket, amount, note);
  revalidatePath("/", "layout");
}

export async function saveSplit(form: FormData) {
  await requireParent();
  const personId = text(form.get("personId"));
  if (!personId) return;
  const split: Split = { tithing: pct(form.get("tithing")), fun: pct(form.get("fun")), save: pct(form.get("save")), stuff: pct(form.get("stuff")), match: pct(form.get("match")) };
  if (split.tithing + split.fun + split.save + split.stuff !== 100) return;
  await family.setSplit(personId, split);
  revalidatePath("/parents", "layout");
}
