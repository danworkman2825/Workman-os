import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SubmitButton } from "@/components/submit-button";
import { Thumb } from "@/components/training/video";
import { Avatar, Card, colorFor } from "@/components/ui";
import { currentParent } from "@/lib/acting";
import { store } from "@/lib/store";
import { DOW } from "@/lib/training/customize";
import { athletes } from "@/lib/training/load";
import { flatItems, moveKey } from "@/lib/training/moves";
import type { Session } from "@/lib/training/types";
import { workouts } from "@/lib/training/workouts";
import { putAway } from "../actions";

/** One kid's workouts this week, each with Edit, plus the ones Mom and Dad built. */
export default async function KidWorkouts({ params }: PageProps<"/parents/training/[slug]">) {
  const { slug } = await params;
  const [parent, people, all, built, videos] = await Promise.all([currentParent(), store.people(), athletes(), workouts.all(), workouts.videos()]);
  if (!parent) redirect("/parents");
  const kid = people.find((p) => p.slug === slug && p.role !== "parent");
  if (!kid) notFound();
  const a = all.get(kid.id);
  const mine = built.filter((w) => w.personId === kid.id && !w.slot);
  const live = mine.filter((w) => !w.archived);
  const away = mine.filter((w) => w.archived);
  const plan = a ? [...a.week.sessions.filter((s) => !s.own), ...(a.daily ? [a.daily.session] : [])] : [];
  const crew = people.filter((p) => all.has(p.id));

  const row = (s: Pick<Session, "title" | "blocks" | "minutes">, when: string, href: string, note?: string) => {
    const items = flatItems(s);
    const withVideo = items.filter((i) => videos[moveKey(i.name)]);
    return (
      <div className="flex items-center gap-3 py-3">
        <Thumb video={withVideo[0] && videos[moveKey(withVideo[0].name)]} n={items.length} className="w-[76px]" play={false} small />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold leading-snug">{s.title}</p>
          <p className="text-[13px] text-muted">{when} · {s.minutes} min{note ? ` · ${note}` : ""}</p>
          <p className="text-[13px] text-muted">{withVideo.length ? `${withVideo.length} of ${items.length} moves have a video` : `${items.length} ${items.length === 1 ? "move" : "moves"}, no videos yet`}</p>
        </div>
        <Link href={href} aria-label={`Edit ${s.title}`} className="grid min-h-11 flex-none place-items-center rounded-full border border-ring px-4 text-[14px] font-bold">Edit</Link>
      </div>
    );
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-24 pt-[max(22px,env(safe-area-inset-top))] md:max-w-[1000px]">
      <header>
        <Link href="/parents/training" className="-ml-2 inline-block px-2 py-2 text-[14px] font-bold text-muted">← Kids&apos; training</Link>
        <div className="mt-1 flex items-center gap-3">
          <Avatar initials={kid.initials} size={44} color={colorFor(kid.id, people)} />
          <h1 className="display min-w-0 flex-1 text-[30px]">{kid.displayName}&apos;s workouts</h1>
          {a && <Link href={`/parents/training/${slug}/edit`} className="grid min-h-11 flex-none place-items-center rounded-btn bg-volt px-4 text-[15px] font-extrabold text-onvolt">+ New</Link>}
        </div>
        {crew.length > 1 && (
          <nav className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Kids">
            {crew.map((p) => <Link key={p.id} href={`/parents/training/${p.slug}`} aria-current={p.id === kid.id ? "page" : undefined} className={`grid min-h-11 flex-none place-items-center rounded-full border px-4 text-[14px] font-bold ${p.id === kid.id ? "border-inv bg-inv text-oninv" : "border-ring bg-card"}`}>{p.displayName}</Link>)}
          </nav>
        )}
      </header>

      {!a ? (
        <Card className="p-5 text-sm text-muted">Pick a plan for {kid.displayName} first, on the Kids&apos; training page. Then you can build workouts on top of it.</Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          <Card className="px-4 pb-1 pt-4">
            <h2 className="display text-[21px]">Built by you</h2>
            {live.length === 0 && <p className="pb-3 pt-1.5 text-[14px] text-muted">Nothing yet. Tap New to build one, then paste a YouTube link on any move.</p>}
            <ul>{live.map((w) => <li key={w.id} className="border-t border-line first:border-0">{row(w, w.days.length ? w.days.map((d) => DOW[d]).join(", ") : "Any day", `/parents/training/${slug}/edit?w=${w.id}`)}</li>)}</ul>
          </Card>
          <Card className="px-4 pb-1 pt-4">
            <h2 className="display text-[21px]">{a.started ? `The plan · week ${a.weekNo}` : "The plan · week 1"}</h2>
            <ul>{plan.map((s) => <li key={s.key} className="border-t border-line first:border-0">{row(s, s.day === "Daily" ? "Every day" : s.day, `/parents/training/${slug}/edit?s=${encodeURIComponent(s.key)}`, s.edited ? "changed by you" : undefined)}</li>)}</ul>
          </Card>
          {away.length > 0 && (
            <Card className="px-4 py-4">
              <details>
                <summary className="min-h-11 cursor-pointer text-[16px] font-bold leading-[44px]">Put away ({away.length})</summary>
                <ul>
                  {away.map((w) => (
                    <li key={w.id} className="flex items-center gap-3 border-t border-line py-2.5">
                      <p className="min-w-0 flex-1 text-[16px] font-bold">{w.title}</p>
                      <form action={putAway.bind(null, w.id, false)}><SubmitButton pending="…" className="min-h-11 rounded-full bg-volt px-4 text-[14px] font-extrabold text-onvolt">Bring back</SubmitButton></form>
                    </li>
                  ))}
                </ul>
              </details>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
