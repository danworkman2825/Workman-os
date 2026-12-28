import { redirect } from "next/navigation";
import { colorFor } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { features } from "@/lib/features";
import { store } from "@/lib/store";
import { JobsEditor } from "./editor";

/** Every job, by kid, each with an Edit button. */
export default async function Jobs() {
  const [parent, people, jobs, removed, on] = await Promise.all([
    currentParent(),
    store.people(),
    store.responsibilities(),
    store.removedResponsibilities(),
    features(),
  ]);
  if (!parent) redirect("/parents");
  const kids = people.filter((p) => p.role !== "parent").map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, color: colorFor(p.id, people) }));
  return <JobsEditor kids={kids} jobs={jobs} removedCount={removed.length} pillars={on.mvscl} />;
}
