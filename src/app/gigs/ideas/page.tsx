import type { Metadata } from "next";
import Link from "next/link";
import { GigIdeas } from "@/components/gig-ideas";
import { colorFor } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { family } from "@/lib/family";
import { seasonOf } from "@/lib/house-ideas";
import { store } from "@/lib/store";

export const metadata: Metadata = { title: "Gig ideas" };

export default async function Ideas() {
  const [people, gigs, me] = await Promise.all([store.people(), family.gigs(), store.me()]);
  const who = (role: (r: string) => boolean) => people.filter((p) => role(p.role)).map((p) => ({ id: p.id, name: p.displayName, initials: p.initials, color: colorFor(p.id, people), hasPin: p.hasPin }));
  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-12 pt-[max(22px,env(safe-area-inset-top))]">
      <header>
        <Link href="/gigs" className="-ml-2 inline-block px-2 py-2 text-[14px] font-bold text-muted">← Gigs</Link>
        <h1 className="display mt-1 text-[34px]">Gig ideas</h1>
        <p className="mt-1 text-[15px] text-muted">Pick one, set what it pays, and post it.</p>
      </header>
      <GigIdeas
        kids={who((r) => r === "teen" || r === "kid" || r === "little")}
        parents={who((r) => r === "parent").filter((p) => p.hasPin)}
        needsPin={me?.role !== "parent"}
        season={seasonOf(todayISO())}
        taken={gigs.map((g) => g.title)}
      />
    </main>
  );
}
