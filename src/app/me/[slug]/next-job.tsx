"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Check, PartyPopper, Zap } from "lucide-react";
import { toggleDone } from "@/app/actions";
import { THEME_ART, type KidTheme } from "@/lib/kid-themes";

/**
 * The kid page's hero: one job at a time, with a big "I did it" button.
 * The rest of today's list sits underneath for anyone who wants to work out of order.
 */
export function NextJob({ id, title, sub, name, goalLeft, theme = null, gamesHref = null, trainHref = null }: { id: string | null; title: string | null; sub: string; name: string; goalLeft: number | null; theme?: KidTheme | null; gamesHref?: string | null; trainHref?: string | null }) {
  const [pending, start] = useTransition();
  const all = !id && !trainHref;
  return (
    <section className="relative isolate overflow-hidden rounded-[22px] bg-pine p-5 text-[#f9faf6] md:flex md:min-h-[230px] md:flex-col md:justify-center md:p-8">
      {theme ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={THEME_ART[theme]} alt="" aria-hidden className="absolute inset-y-0 right-0 -z-20 h-full w-[78%] object-cover object-[78%_100%] md:w-[62%] lg:w-[56%]" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,var(--color-pine)_34%,color-mix(in_srgb,var(--color-pine)_84%,transparent)_54%,transparent_84%)] md:bg-[linear-gradient(90deg,var(--color-pine)_44%,color-mix(in_srgb,var(--color-pine)_70%,transparent)_56%,transparent_74%)]" />
        </>
      ) : (
        <>
          <div aria-hidden className="absolute -right-10 -top-10 -z-10 h-44 w-44 rounded-full border border-dashed border-volt/30" />
          <div aria-hidden className="absolute right-5 top-5 -z-10 grid h-20 w-20 place-items-center rounded-full bg-white/[0.06] text-volt">
            {all ? <PartyPopper size={40} strokeWidth={1.8} /> : <Zap size={40} strokeWidth={1.8} />}
          </div>
        </>
      )}
      <p className="eyebrow flex items-center gap-1.5 !text-volt">{all ? <><Check size={15} aria-hidden /> Clear to earn</> : <><Zap size={15} aria-hidden /> {trainHref ? "Training next" : "Your next job"}</>}</p>
      <h2 className={`display mt-2 ${theme ? "max-w-[66%] md:max-w-[52%]" : "max-w-[78%]"} text-[30px] md:text-[40px]`}>{all ? `Nice work, ${name}!` : title}</h2>
      <p className="mt-1.5 max-w-[66%] text-[15px] text-white/80">{sub}</p>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {all ? (
          <a href={gamesHref ?? "#gigs"} className="flex h-12 items-center gap-2 rounded-btn bg-volt px-5 text-[16px] font-extrabold text-onvolt">
            {gamesHref ? "Play games" : "Explore gigs"}
          </a>
        ) : trainHref ? (
          <Link href={trainHref} className="flex h-12 items-center rounded-btn bg-volt px-5 text-[16px] font-extrabold text-onvolt">Let&apos;s go</Link>
        ) : (
          <button
            disabled={pending}
            onClick={() => start(() => toggleDone(id!, true))}
            className="flex h-12 items-center gap-2 rounded-btn bg-volt px-5 text-[16px] font-extrabold text-onvolt transition active:scale-[0.97] disabled:opacity-70"
          >
            <Check size={20} strokeWidth={2.6} aria-hidden />
            {pending ? "Nice!" : "I did it!"}
            <span className="rounded-full bg-pine/10 px-2 py-0.5 text-[13px]">+1</span>
          </button>
        )}
        {goalLeft !== null && goalLeft > 0 && <span className="rounded-full bg-pine/75 px-2.5 py-1 text-[14px] text-white/90">{goalLeft} to your goal</span>}
      </div>
    </section>
  );
}
