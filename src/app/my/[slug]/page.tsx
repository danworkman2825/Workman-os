import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isSlug, nameFrom } from "@/lib/own-app";

export async function generateMetadata({ params }: PageProps<"/my/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (!isSlug(slug)) return {};
  return {
    title: nameFrom(slug),
    description: "Put it on your phone.",
    robots: { index: false, follow: false },
    manifest: `/my/${slug}/manifest`,
    icons: { apple: [{ url: `/my/${slug}/icon?v=2&size=180`, sizes: "180x180" }] },
    appleWebApp: { capable: true, title: nameFrom(slug), statusBarStyle: "default" },
  };
}

/** The link someone opens once, in Safari, to put their own app on their phone. */
export default async function MyApp({ params }: PageProps<"/my/[slug]">) {
  const { slug } = await params;
  if (!isSlug(slug)) notFound();
  const steps = [
    <>Tap <b>Share</b>. Don&apos;t see it? Tap <b>•••</b> first.</>,
    <>Scroll down and tap <b>Add to Home Screen</b>.</>,
    <>Tap <b>Add</b>, then open it from your home screen.</>,
  ];
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center gap-7 px-5 py-10">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/my/${slug}/icon?v=2&size=512`} alt="" width={120} height={120} className="mx-auto rounded-[27px]" />
        <h1 className="display mt-6 text-[34px]">{nameFrom(slug)}&apos;s app</h1>
        <p className="mt-2 text-[17px] text-muted">Put it on your phone in three taps.</p>
      </div>
      <ol className="rounded-card border border-line bg-card px-[18px]">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-3.5 border-t border-line py-4 text-[17px] leading-snug first:border-t-0">
            <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-volt text-[15px] font-extrabold text-onvolt">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <p className="text-center text-[15px] text-muted">
        The first time, we&apos;ll email you a code to sign in. On an iPhone, open this page in Safari.
      </p>
      <Link href={`/me/${slug}`} className="text-center text-[15px] font-bold underline underline-offset-4">Just open it here</Link>
    </main>
  );
}
