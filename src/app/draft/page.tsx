import type { Metadata } from "next";
import { colorFor } from "@/components/ui";
import { hourNow, todayISO } from "@/lib/dates";
import { family } from "@/lib/family";
import { seasonOf } from "@/lib/house-ideas";
import { whenLabel } from "@/lib/jobs";
import { themeFor } from "@/lib/kid-themes";
import { store } from "@/lib/store";
import { DraftDay } from "./draft-day";

export const metadata: Metadata = { title: "Draft day" };

/** Draft day: each house job pops up and the family decides together who gets it. Nothing changes until a parent starts the lineup. */
export default async function Draft() {
  const [people, jobs, me, gigs] = await Promise.all([store.people(), store.responsibilities(), store.me(), family.gigs().catch(() => [])]);
  const kids = people
    .filter((p) => p.role === "teen" || p.role === "kid" || p.role === "little")
    .map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, color: colorFor(p.id, people), theme: themeFor(p.slug) }));
  const parents = people.filter((p) => p.role === "parent" && p.hasPin).map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, color: colorFor(p.id, people) }));
  const kidIds = new Set(kids.map((k) => k.id));
  return (
    <DraftDay
      kids={kids}
      parents={parents}
      needsPin={me?.role !== "parent"}
      jobs={jobs.filter((j) => j.house && kidIds.has(j.personId)).map((j) => ({ id: j.id, title: j.title, when: whenLabel(j), kid: j.personId }))}
      afterNoon={hourNow() >= 12}
      season={seasonOf(todayISO())}
      gigTitles={gigs.map((g) => g.title)}
    />
  );
}
