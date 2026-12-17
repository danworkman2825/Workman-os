import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { redirect } from "next/navigation";
import { viewer } from "@/lib/acting";
import { addDays, canKeepPrivate, mvscl, questionFor } from "@/lib/mvscl";
import { weekStartISO } from "@/lib/dates";
import { store } from "@/lib/store";
import { PILLARS, type Pillar } from "@/lib/types";
import { ReviewForm, type ReviewInit } from "./review-form";

export default async function SundayReview() {
  await requireFeature("mvscl");
  const v = await viewer();
  if (!v) redirect("/mvscl");
  const week = weekStartISO();
  const mine = (await mvscl.checkins(addDays(week, -7))).filter((c) => c.personId === v.id);
  const now = mine.find((c) => c.weekOf === week);
  const last = mine.find((c) => c.weekOf === addDays(week, -7));
  const questions = Object.fromEntries(PILLARS.map((p) => [p, now?.notes.find((n) => n.pillar === p)?.question ?? questionFor(p, v.role, week)])) as Record<Pillar, string>;
  const init: ReviewInit = {
    ratings: now?.ratings ?? {},
    answers: Object.fromEntries((now?.notes ?? []).map((n) => [n.pillar, { answer: n.answer, private: n.private }])),
    focusPillar: now?.focusPillar ?? null,
    focusText: now?.focusText ?? "",
  };
  const kid = v.role === "kid" || v.role === "little";
  const otherParent = v.role === "parent" ? (await store.people()).find((p) => p.role === "parent" && p.id !== v.id) : null;
  const shareLabel = otherParent ? `Share with ${otherParent.displayName}` : "Share with Mom and Dad";

  return (
    <main className="mx-auto flex max-w-[620px] flex-col gap-3.5 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href="/mvscl" className="eyebrow">← MVSCL</Link>
      <header>
        <p className="eyebrow">{v.displayName} · Sunday review</p>
        <h1 className="display mt-1 text-[38px]">How was your week?</h1>
        <p className="mt-2 text-[14px] font-semibold text-muted">
          Rate each pillar. The question under it is optional{canKeepPrivate(v.role) ? ", and you choose who sees each answer" : ""}.
        </p>
      </header>
      {last?.focusText && (
        <section className="rounded-card border border-line bg-card px-4 py-3">
          <p className="eyebrow">Last week you said you&apos;d</p>
          <p className="mt-1 text-[15px] font-bold">{last.focusText}</p>
        </section>
      )}
      <ReviewForm questions={questions} lastWeek={last?.ratings ?? {}} canPrivate={canKeepPrivate(v.role)} shareLabel={shareLabel} kid={kid} init={init} />
    </main>
  );
}
