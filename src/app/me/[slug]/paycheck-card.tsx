import { logPaycheck } from "@/app/core-actions";
import { Card } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

/** Leo's job: log a paycheck and it lands in the same jars, with Mom and Dad's My Stuff match. */
export function PaycheckCard({ personId, name, self = true }: { personId: string; name: string; self?: boolean }) {
  return (
    <Card className="px-4 py-3">
      <p className="eyebrow">{self ? "Got paid?" : `${name}'s paycheck`}</p>
      <p className="mt-1 text-[13px] text-muted">
        {self ? "Log your paycheck. It splits into your jars like everything else, and Mom and Dad match your My Stuff." : `Log it here or ${name} logs it on their own phone. Same jars, same match.`}
      </p>
      <form action={logPaycheck} className="mt-2.5 flex gap-2">
        <input type="hidden" name="personId" value={personId} />
        <input name="amount" required inputMode="decimal" placeholder="$ amount" aria-label={`${name}'s paycheck amount`} className="w-28 min-w-0 rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" />
        <input name="note" placeholder="Where from" maxLength={60} aria-label="Where from" className="min-w-0 flex-1 rounded-btn border border-line bg-canvas px-3 py-2.5 text-sm font-semibold" />
        <SubmitButton pending="…" className="rounded-btn bg-inv px-4 py-2.5 text-sm font-black uppercase italic text-oninv">Log</SubmitButton>
      </form>
    </Card>
  );
}
