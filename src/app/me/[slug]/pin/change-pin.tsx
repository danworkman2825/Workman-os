"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { changeMyPin } from "@/app/prize-actions";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];
const STEPS = ["Your old PIN", "Pick a new PIN", "Type it again"] as const;

export function ChangePin({ personId, slug }: { personId: string; slug: string }) {
  const [st, setSt] = useState<{ step: number; vals: string[] }>({ step: 0, vals: ["", "", ""] });
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const step = st.step;
  const cur = st.vals[step];

  function save(v: string[]) {
    start(async () => {
      const res = await changeMyPin(personId, v[0], v[1]);
      if (res.ok) setDone(true);
      else {
        setMsg(res.message);
        setSt({ step: 0, vals: ["", "", ""] });
      }
    });
  }

  function press(k: string) {
    if (pending) return;
    setMsg(null);
    const vals = [...st.vals];
    vals[step] = k === "del" ? cur.slice(0, -1) : (cur + k).slice(0, 4);
    if (vals[step].length < 4) return setSt({ step, vals });
    if (step < 2) return setSt({ step: step + 1, vals });
    if (vals[1] !== vals[2]) {
      setMsg("Those didn't match. Pick a new PIN again.");
      return setSt({ step: 1, vals: [vals[0], "", ""] });
    }
    setSt({ step, vals });
    save(vals);
  }

  if (done)
    return (
      <div className="flex w-full flex-col items-center gap-4 text-center">
        <p className="display text-[32px]">New PIN saved</p>
        <p className="text-muted">Use it next time you tap your name.</p>
        <Link href={`/me/${slug}`} className="w-full rounded-btn bg-volt py-4 text-center font-black uppercase italic text-onvolt">Back to my day</Link>
      </div>
    );

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <p className="text-[15px] font-extrabold uppercase tracking-wide">{STEPS[step]}</p>
      <div className="flex gap-4" aria-label={`${cur.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-4 w-4 rounded-full ${i < cur.length ? "bg-ink" : "bg-ring"}`} />
        ))}
      </div>
      <p className="h-5 text-sm font-semibold text-muted" role="status">{pending ? "Saving" : msg ?? ""}</p>
      <div className="grid w-full grid-cols-3 gap-3">
        {KEYS.map((k, i) =>
          k === "" ? <span key={i} /> : (
            <button key={i} onClick={() => press(k)} aria-label={k === "del" ? "Delete" : k} className="h-[72px] rounded-btn border border-line bg-card text-2xl font-extrabold active:bg-soft">
              {k === "del" ? "⌫" : k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
