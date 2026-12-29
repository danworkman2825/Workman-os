import { redirect } from "next/navigation";
import { currentParent } from "@/lib/acting";
import { store } from "@/lib/store";
import { athletes } from "@/lib/training/load";

/** Kids' workouts opens straight on a kid's list. The other kids are one tap away at the top. */
export default async function KidsWorkouts() {
  const [parent, people, all] = await Promise.all([currentParent(), store.people(), athletes()]);
  if (!parent) redirect("/parents");
  const kid = people.find((p) => p.role !== "parent" && all.has(p.id));
  redirect(kid ? `/parents/training/${kid.slug}` : "/parents/training/progress");
}
