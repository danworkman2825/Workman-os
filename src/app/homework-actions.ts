"use server";

import { revalidatePath } from "next/cache";
import { canActFor, currentParent } from "@/lib/acting";
import { todayISO } from "@/lib/dates";
import { homework } from "@/lib/homework";
import { notify } from "@/lib/push";
import { store } from "@/lib/store";

async function ownerOf(id: string) {
  return (await homework.items("1970-01-01")).find((i) => i.id === id) ?? null;
}

export async function addHomework(personId: string, subject: string, detail: string) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  const s = subject.trim().slice(0, 60);
  if (!s) return;
  await homework.add({ personId, subject: s, detail: detail.trim().slice(0, 200) || null, dueOn: null });
  await homework.setNone(personId, todayISO(), false).catch(() => {});
  revalidatePath("/", "layout");
}

export async function setHomeworkDone(id: string, done: boolean) {
  const item = await ownerOf(id);
  if (!item || !(await canActFor(item.personId))) throw new Error("Enter your PIN first.");
  await homework.setDone(id, done);
  if (done) {
    const left = (await homework.items(todayISO())).filter((i) => i.personId === item.personId && !i.done);
    if (left.length === 0) {
      const people = await store.people();
      const kid = people.find((p) => p.id === item.personId);
      await notify(people.filter((p) => p.role === "parent").map((p) => p.id), {
        title: `${kid?.displayName ?? "Someone"} finished homework`,
        body: "Take a look when you get a minute.",
        url: "/parents#homework",
      });
    }
  }
  revalidatePath("/", "layout");
}

export async function removeHomework(id: string) {
  const item = await ownerOf(id);
  if (!item || !(await canActFor(item.personId))) throw new Error("Enter your PIN first.");
  await homework.remove(id);
  revalidatePath("/", "layout");
}

export async function noHomeworkToday(personId: string, none: boolean) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  await homework.setNone(personId, todayISO(), none);
  revalidatePath("/", "layout");
}

export async function checkHomework(personId: string, checked: boolean) {
  const parent = await currentParent();
  if (!parent) throw new Error("Parents only.");
  await homework.check(personId, todayISO(), checked, parent.id);
  if (checked) await notify([personId], { title: "Homework checked", body: `${parent.displayName} looked it over. Nice work.`, url: "/" });
  revalidatePath("/", "layout");
}
