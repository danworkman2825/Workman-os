import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Avatar } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { store } from "@/lib/store";
import { ChangePin } from "./change-pin";

export default async function PinPage({ params }: PageProps<"/me/[slug]/pin">) {
  const { slug } = await params;
  const me = (await store.people()).find((p) => p.slug === slug);
  if (!me) notFound();
  if (!(await canActFor(me.id))) redirect(`/who/${slug}?next=/me/${slug}/pin`);
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col items-center gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
      <Link href={`/me/${slug}`} className="eyebrow self-start">← My day</Link>
      <Avatar initials={me.initials} size={72} />
      <h1 className="display text-[36px]">Change my PIN</h1>
      <ChangePin personId={me.id} slug={me.slug} />
    </main>
  );
}
