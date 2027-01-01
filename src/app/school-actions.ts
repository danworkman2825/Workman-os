"use server";

import { revalidatePath } from "next/cache";
import { currentParent } from "@/lib/acting";
import { school } from "@/lib/school";

/** "I turned it in" (or undo). The database checks it's their own, or a parent's tap, and still open. */
export async function sayTurnedIn(workId: string, done: boolean) {
  await school.sayDone(workId, done);
  revalidatePath("/", "layout");
}

/** Points for each missing assignment the school confirms. 0 turns it off. Only counts from now on. */
export async function setSchoolPoints(form: FormData) {
  if (!(await currentParent())) throw new Error("Parents only.");
  const n = Math.round(Number(form.get("points")));
  if (!(n >= 0 && n <= 100)) return;
  await school.setPoints(n);
  revalidatePath("/", "layout");
}
