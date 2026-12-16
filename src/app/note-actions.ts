"use server";

import { revalidatePath } from "next/cache";
import { canActFor } from "@/lib/acting";
import { notes } from "@/lib/notes";

/** A kid taps "Got it" on a note meant for them. */
export async function noteSeen(id: string) {
  const n = (await notes.active()).find((x) => x.id === id);
  if (!n || !n.forPerson) return;
  if (!(await canActFor(n.forPerson))) throw new Error("Enter your PIN first.");
  await notes.seen(id);
  revalidatePath("/", "layout");
}
