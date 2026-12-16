"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveCheckin } from "@/app/actions";
import { PILLAR_LABEL, PILLAR_LETTER, PILLARS, type Pillar } from "@/lib/types";

type Rating = 1 | 2 | 3;
const CHOICES: { value: Rating; label: string }[] = [
  { value: 3, label: "Strong" },
  { value: 2, label: "Steady" },
  { value: 1, label: "Needs love" },
];

export type ReviewInit = {
  ratings: Partial<Record<Pillar, Rating>>;
  answers: Partial<Record<Pillar, { answer: string; private: boolean }>>;
  focusPillar: Pillar | null;
  focusText: string;
};

export function ReviewForm({
  questions,
  lastWeek,
  canPrivate,
  shareLabel,
  kid,
  init,
}: {
  shareLabel: string;
  questions: Record<Pillar, string>;
  lastWeek: Partial<Record<Pillar, Rating>>;
  canPrivate: boolean;
  kid: boolean;
  init: ReviewInit;
}) {
  const router = useRouter();
  const [ratings, setRatings] = useState(init.ratings);
  const [answers, setAnswers] = useState(init.answers);
  const [open, setOpen] = useState<Partial<Record<Pillar, boolean>>>(
    Object.fromEntries(PILLARS.map((p) => [p, Boolean(init.answers[p]?.answer)])),
  );
  const [focusPillar, setFocusPillar] = useState<Pillar | null>(init.focusPillar);
  const [focusText, setFocusText] = useState(init.focusText);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);

  const rated = PILLARS.filter((p) => ratings[p]).length;
  // Suggest the pillar that needs the most love, unless they've picked one.
  const lowest = PILLARS.filter((p) => ratings[p]).sort((a, b) => (ratings[a] ?? 3) - (ratings[b] ?? 3))[0] ?? null;
  const focus = focusPillar ?? lowest;

  function save() {
    start(async () => {
      await saveCheckin({
        ratings,
        notes: PILLARS.filter((p) => answers[p]?.answer.trim()).map((p) => ({
          pillar: p,
          question: questions[p],
          answer: answers[p]!.answer,
          private: Boolean(answers[p]!.private),
        })),
        focusPillar: focus,
        focusText: focusText || null,
      });
      setSaved(true);
      router.push("/mvscl?saved=1");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {PILLARS.map((p) => (
        <section key={p} className="rounded-card border border-line bg-card p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-[8px] bg-inv text-[16px] font-black italic text-oninv" aria-hidden>
              {PILLAR_LETTER[p]}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="display text-[22px]">{PILLAR_LABEL[p]}</h2>
              {lastWeek[p] && (
                <p className="text-[12px] font-semibold text-muted">
                  Last week: {CHOICES.find((c) => c.value === lastWeek[p])?.label}
                </p>
              )}
            </div>
          </div>
          <div role="radiogroup" aria-label={`${PILLAR_LABEL[p]} this week`} className="mt-3 grid grid-cols-3 gap-2">
            {CHOICES.map((c) => {
              const on = ratings[p] === c.value;
              return (
                <button
                  key={c.value}
                  role="radio"
                  aria-checked={on}
                  onClick={() => setRatings((r) => ({ ...r, [p]: c.value }))}
                  className={`h-12 rounded-btn border text-[13px] font-extrabold uppercase tracking-wide ${
                    on ? "border-ink bg-inv text-oninv" : "border-line bg-card text-ink"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          {open[p] ? (
            <div className="mt-3">
              <label className="text-[13px] font-bold" htmlFor={`a-${p}`}>
                {questions[p]}
              </label>
              <textarea
                id={`a-${p}`}
                rows={kid ? 2 : 3}
                value={answers[p]?.answer ?? ""}
                onChange={(e) => setAnswers((a) => ({ ...a, [p]: { answer: e.target.value, private: a[p]?.private ?? false } }))}
                className="mt-1.5 w-full rounded-btn border border-line bg-canvas p-3 text-[15px] outline-none focus:border-ink"
                placeholder={kid ? "Say it in a few words" : "A sentence or two is plenty"}
              />
              {canPrivate ? (
                <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Who sees this answer">
                  {[false, true].map((priv) => {
                    const on = Boolean(answers[p]?.private) === priv;
                    return (
                      <button
                        key={String(priv)}
                        role="radio"
                        aria-checked={on}
                        onClick={() => setAnswers((a) => ({ ...a, [p]: { answer: a[p]?.answer ?? "", private: priv } }))}
                        className={`h-9 rounded-btn border px-3 text-[12px] font-extrabold uppercase tracking-wide ${
                          on ? "border-ink bg-inv text-oninv" : "border-line text-muted"
                        }`}
                      >
                        {priv ? "Keep it to me" : shareLabel}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1.5 text-[12px] font-semibold text-muted">Mom and Dad will see this.</p>
              )}
            </div>
          ) : (
            <button onClick={() => setOpen((o) => ({ ...o, [p]: true }))} className="mt-3 text-left text-[13px] font-bold text-muted underline-offset-4 hover:underline">
              + {questions[p]} <span className="font-semibold">(optional)</span>
            </button>
          )}
        </section>
      ))}

      <section className="rounded-card bg-[#111214] p-4 text-white">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60">Next week&apos;s focus</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {PILLARS.map((p) => (
            <button
              key={p}
              aria-pressed={focus === p}
              onClick={() => setFocusPillar(p)}
              className={`h-9 rounded-btn px-3 text-[12px] font-extrabold uppercase tracking-wide ${
                focus === p ? "bg-white text-[#111214]" : "border border-white/25 text-white/80"
              }`}
            >
              {PILLAR_LABEL[p]}
            </button>
          ))}
        </div>
        <input
          value={focusText}
          onChange={(e) => setFocusText(e.target.value)}
          maxLength={200}
          placeholder={kid ? "One thing you'll do" : "One thing you'll do about it"}
          className="mt-3 h-12 w-full rounded-btn border border-white/20 bg-white/5 px-3 text-[15px] text-white outline-none placeholder:text-white/40 focus:border-white/60"
        />
      </section>

      <button
        onClick={save}
        disabled={pending || rated < PILLARS.length || saved}
        className="h-14 rounded-btn bg-volt text-[15px] font-black uppercase italic text-onvolt disabled:opacity-40"
      >
        {pending || saved ? "Saving" : rated < PILLARS.length ? `Rate all five (${rated}/5)` : "Save and share at huddle"}
      </button>
    </div>
  );
}
