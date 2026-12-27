import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/ui";
import { store } from "@/lib/store";
import { PinPad } from "./pin-pad";

export default async function WhoPage({ params, searchParams }: PageProps<"/who/[slug]">) {
  const { slug } = await params;
  const next = (await searchParams).next;
  const person = (await store.people()).find((p) => p.slug === slug);
  if (!person) notFound();
  // Kids' pages have no PIN. Only the private extras (Jarvis chat, the Sunday review) still ask a kid for one.
  const priv = typeof next === "string" && (next.startsWith("/jarvis") || next.startsWith("/mvscl"));
  if (person.role !== "parent" && !priv) redirect(typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : `/me/${slug}`);
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col items-center gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
      <Link href={typeof next === "string" && next.startsWith("/mvscl") ? "/mvscl" : "/"} className="eyebrow self-start">
        ← Back
      </Link>
      <Avatar initials={person.initials} size={88} />
      <div className="text-center">
        <p className="eyebrow">Hey</p>
        <h1 className="display text-[44px]">{person.displayName}</h1>
      </div>
      <PinPad personId={person.id} slug={person.slug} hasPin={person.hasPin} next={typeof next === "string" ? next : undefined} />
    </main>
  );
}
