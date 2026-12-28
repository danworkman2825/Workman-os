import { Card } from "@/components/ui";
import type { Athlete } from "@/lib/training/engine";
import { WeekStrip } from "./bits";

/** The 12 weeks at a glance, the phases, and why the plan works. */
export function PlanCards({ a }: { a: Athlete }) {
  const { program, week } = a;
  const phaseIdx = program.phases.findIndex((p) => p.name === week.phase);
  return (
    <>
      <Card className="p-4">
        <span className="eyebrow">The plan</span>
        <div className="mt-3">
          <WeekStrip weeks={a.weekly} current={a.started ? a.weekNo : 0} />
        </div>
        <ol className="mt-3">
          {program.phases.map((p, i) => (
            <li key={p.name} className={`flex gap-3 border-t border-line py-2.5 first:border-0 ${i === phaseIdx ? "" : "opacity-60"}`}>
              <span className={`mt-0.5 h-3 w-3 flex-none rounded-full ${i < phaseIdx ? "bg-ink" : i === phaseIdx ? "bg-volt ring-2 ring-ink" : "border-2 border-ring"}`} />
              <div>
                <p className="text-sm font-extrabold">
                  {p.name} <span className="font-semibold text-muted">· {p.weeks}</span>
                </p>
                <p className="text-xs text-muted">{p.goal}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <details className="rounded-card border border-line bg-card p-4">
        <summary className="eyebrow cursor-pointer">How this plan works</summary>
        <p className="mt-2 text-sm text-muted">{program.summary}</p>
        <ul className="mt-2 list-disc pl-5 text-sm text-muted">
          {program.principles.map((p) => (
            <li key={p} className="mt-1">{p}</li>
          ))}
        </ul>
      </details>
    </>
  );
}
