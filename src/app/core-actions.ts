"use server";

import { revalidatePath } from "next/cache";
import { currentParent } from "@/lib/acting";
import { family } from "@/lib/family";
import { EXTRAS, setFeature, type Extra } from "@/lib/features";

async function requireParent() {
  const p = await currentParent();
  if (!p) throw new Error("Parents only.");
  return p;
}
function text(v: FormDataEntryValue | null, max = 80) {
  const t = String(v ?? "").trim().slice(0, max);
  return t.length ? t : null;
}

/** Parent switches a feature outside the core on or off. */
export async function toggleFeature(key: Extra, on: boolean) {
  await requireParent();
  if (!EXTRAS.includes(key)) return;
  await setFeature(key, on);
  revalidatePath("/", "layout");
}

/** One goal per kid: X points (each job adds its own points) earns a reward. Saving starts the count over. */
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
