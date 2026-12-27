"use server";

import { revalidatePath } from "next/cache";
import { canActFor, currentParent } from "@/lib/acting";
import { prizes } from "@/lib/prizes";
import { notify } from "@/lib/push";
import { store } from "@/lib/store";

export async function askForPrize(prizeId: string, personId: string) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  try {
    await prizes.ask(prizeId, personId);
  } catch {
    return { ok: false as const, message: "Not enough points yet." };
  }
  const [people, list] = await Promise.all([store.people(), prizes.prizes()]);
  const kid = people.find((p) => p.id === personId);
  const z = list.find((p) => p.id === prizeId);
  await notify(people.filter((p) => p.role === "parent").map((p) => p.id), {
    title: `${kid?.displayName ?? "Someone"} wants a prize`,
    body: `${z?.title ?? "A prize"} for ${z?.cost ?? "?"} points`,
    url: "/parents/manage#prizes",
  });
  revalidatePath("/", "layout");
  return { ok: true as const };
}

async function requireParent() {
  const p = await currentParent();
  if (!p) throw new Error("Parents only.");
  return p;
}

export async function answerPrize(askId: string, yes: boolean) {
  const parent = await requireParent();
  const ask = (await prizes.asks()).find((a) => a.id === askId);
  await prizes.answer(askId, yes);
  if (ask)
    await notify([ask.personId], {
      title: yes ? "Prize: yes!" : "Prize: not today",
      body: yes ? `${parent.displayName} said yes to ${ask.title}.` : `${parent.displayName} said not today to ${ask.title}. Your points are back.`,
      url: "/",
    });
  revalidatePath("/", "layout");
}

export async function addPrize(form: FormData) {
  await requireParent();
  const title = String(form.get("title") ?? "").trim().slice(0, 80);
  const cost = Math.round(Number(form.get("cost")));
  const forPerson = String(form.get("forPerson") ?? "") || null;
  if (!title || !(cost > 0 && cost <= 10000)) return;
  await prizes.addPrize({ title, cost, forPerson });
  revalidatePath("/", "layout");
}

export async function removePrize(id: string) {
  await requireParent();
  await prizes.removePrize(id);
  revalidatePath("/", "layout");
}

export async function givePoints(form: FormData) {
  await requireParent();
  const personId = String(form.get("personId") ?? "");
  const delta = Math.round(Number(form.get("points")));
  const reason = String(form.get("reason") ?? "").trim().slice(0, 80) || "From Mom and Dad";
  if (!personId || !delta || Math.abs(delta) > 1000) return;
  if (!(await store.people()).some((p) => p.id === personId)) return;
  await prizes.give(personId, delta, reason);
  if (delta > 0) await notify([personId], { title: `+${delta} points`, body: reason, url: "/" });
  revalidatePath("/", "layout");
}

// ---------- PINs ----------
export async function changeMyPin(personId: string, oldPin: string, newPin: string) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  if (!/^\d{4}$/.test(newPin)) return { ok: false as const, message: "Pick 4 numbers." };
  const { hasSupabase, supabaseServer } = await import("@/lib/supabase");
  if (!hasSupabase) return { ok: true as const }; // demo PINs stay 1234
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("wos_change_pin", { p_person: personId, p_old: oldPin, p_new: newPin });
  if (error) return { ok: false as const, message: "Couldn't save that. Ask Mom or Dad." };
  return data ? { ok: true as const } : { ok: false as const, message: "Your old PIN didn't match." };
}

export async function resetPin(form: FormData) {
  await requireParent();
  const personId = String(form.get("personId") ?? "");
  const pin = String(form.get("pin") ?? "");
  if (!/^\d{4}$/.test(pin)) return;
  const { hasSupabase, supabaseServer } = await import("@/lib/supabase");
  if (!hasSupabase) return;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("wos_set_pin", { p_person: personId, p_pin: pin });
  if (error) throw error;
  revalidatePath("/parents", "layout");
}
