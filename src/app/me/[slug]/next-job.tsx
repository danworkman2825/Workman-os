"use client";

import { useTransition } from "react";
import { Check, PartyPopper, Zap } from "lucide-react";
import { toggleDone } from "@/app/actions";

/**
 * The kid page's hero: one job at a time, with a big "I did it" button.
 * The rest of today's list sits underneath for anyone who wants to work out of order.
 */
export function NextJob({ id, title, sub, name, goalLeft }: { id: string | null; title: string | null; sub: string; name: string; goalLeft: number | null }) {
  const [pending, start] = useTransition();
  const all = !id;
  return (
    <section className="relative isolate overflow-hidden rounded-[22px] bg-pine p-5 text-[#f9faf6] md:p-6">
      <div aria-hidden className="absolute -right-10 -top-10 -z-10 h-44 w-44 rounded-full border border-dashed border-volt/30" />
      <div aria-hidden className="absolute right-5 top-5 -z-10 grid h-20 w-20 place-items-center rounded-full bg-white/[0.06] text-volt">
        {all ? <PartyPopper size={40} strokeWidth={1.8} /> : <Zap size={40} strokeWidth={1.8} />}
      </div>
      <p className="eyebrow flex items-center gap-1.5 !text-volt">{all ? <><Check size={15} aria-hidden /> Clear to earn</> : <><Zap size={15} aria-hidden /> Your next job</>}</p>
      <h2 className="display mt-2 max-w-[78%] text-[30px] md:text-[34px]">{all ? `Nice work, ${name}!` : title}</h2>
      <p className="mt-1.5 max-w-[80%] text-[15px] text-[#c5d3ce]">{sub}</p>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        {all ? (
          <a href="#gigs" className="flex h-12 items-center gap-2 rounded-btn bg-volt px-5 text-[16px] font-extrabold text-onvolt">
            Explore gigs
          </a>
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
        {goalLeft !== null && goalLeft > 0 && <span className="text-[14px] text-[#c5d3ce]">{goalLeft} to your goal</span>}
      </div>
    </section>
  );
}
