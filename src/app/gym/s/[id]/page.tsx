import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, InkCard } from "@/components/ui";
import { canActFor } from "@/lib/acting";
import { gym } from "@/lib/gym/data";
import { EXERCISES, exercise, kgToLb, raceWeightsKg } from "@/lib/gym/library";
import { bySession, e1rm, fmtTime, isForTime, paceOf, simSegments, type GymSession, type SetRow } from "@/lib/gym/progress";
import { gymPeople, sexHint } from "@/lib/gym/who";
import { isDemo } from "@/lib/store";
import { fmt } from "@/lib/training/engine";
import { planKeyOf } from "@/lib/training/gym";
import { athleteFor } from "@/lib/training/load";
import { workouts } from "@/lib/training/workouts";
import type { Metric } from "@/lib/training/types";
import { discardSession, reopenSession } from "../../actions";
import { Logger } from "./logger";
import { SimRunner } from "./sim-runner";

const FEEL = ["", "Rough", "Heavy", "Solid", "Strong", "Flying"];

export default async function SessionPage({ params }: PageProps<"/gym/s/[id]">) {
  const { id } = await params;
  const [found, { people }] = await Promise.all([gym.session(id), gymPeople()]);
  if (!found) notFound();
  const { session, sets } = found;
  const owner = people.find((p) => p.id === session.personId);
  const [allowed, history] = await Promise.all([isDemo || canActFor(session.personId), gym.history(session.personId)]);
  const canEdit = allowed;
  const before = history.filter((r) => r.sessionId !== session.id);
  // A kid's workout goes back to their own training page and carries its plan's tests.
  const kid = owner && owner.role !== "parent" ? owner : null;
  const home = kid ? `/train/${kid.slug}` : "/gym";
  const a = kid ? await athleteFor(kid.id) : null;
  const key = planKeyOf(session);
  const log = a?.recent.find((l) => l.sessionKey === key);
  const mark = (m: Metric) => a?.bests.find((b) => b.metric.key === m.key)?.history.find((h) => h.sessionKey === key)?.value ?? null;

  if (session.status === "active" && canEdit) {
    if (isForTime(session)) {
      const [profile, prev] = await Promise.all([
        gym.profile(session.personId, owner ? sexHint(owner) : "m"),
        gym.sessions([session.personId], "2000-01-01"),
      ]);
      const kg = raceWeightsKg(profile.sex, profile.division);
      const segments = simSegments(session.items).map((s) => ({ ...s, weight: s.weight ?? (kg[s.key] ? kgToLb(kg[s.key]) : undefined) }));
      const lastSim = prev.find((p) => p.id !== session.id && p.status === "done" && p.kind === "sim" && p.title === session.title);
      const ghost = lastSim ? (await gym.session(lastSim.id))?.sets.sort((a, b) => a.exOrder - b.exOrder).map((r) => r.seconds ?? 0) ?? [] : [];
      return <SimRunner session={session} sets={sets} segments={segments} ghost={ghost} />;
    }
    // Last time each exercise was done, for the "last time" line in the logger.
    const last: Record<string, { weight: number | null; reps: number | null; meters: number | null; seconds: number | null }[]> = {};
    for (const it of session.items) {
      const same = before.filter((r) => r.exerciseKey === it.key && (!it.meters || exercise(it.key).measure !== "distance" || r.meters === it.meters));
      const prior = bySession(same)[0];
      if (prior) last[it.key] = prior.map((r) => ({ weight: r.weight, reps: r.reps, meters: r.meters, seconds: r.seconds }));
    }
    const library = EXERCISES.map((e) => ({ key: e.key, name: e.name, category: e.category }));
    if (!kid) return <Logger session={session} sets={sets} last={last} library={library} />;
    const tests = new Set(a?.program.weeks.flatMap((w) => w.sessions).find((s) => s.key === session.planKey)?.blocks.flatMap((b) => b.items.map((i) => i.test)));
    const metrics = a?.program.metrics.filter((m) => tests.has(m.key)) ?? [];
    return (
      <Logger
        session={session}
        sets={sets}
        last={last}
        library={library}
        home={home}
        videos={await workouts.videos()}
        athletic={{
          metrics,
          bests: Object.fromEntries(a?.bests.map((b) => [b.metric.key, b.best]) ?? []),
          marks: Object.fromEntries(metrics.flatMap((m) => (mark(m) === null ? [] : [[m.key, String(mark(m))]]))),
          body: log?.body ?? null,
          effort: log?.effort ?? null,
        }}
      />
    );
  }

  return <Summary session={session} sets={sets} before={before} canEdit={canEdit} owner={owner?.displayName ?? ""} home={home} who={kid?.slug} tests={(a?.program.metrics ?? []).flatMap((m) => (mark(m) === null ? [] : [{ label: m.label, value: fmt(m, mark(m)) }]))} />;
}

function Summary({ session, sets: all, before, canEdit, owner, home, who, tests }: { session: GymSession; sets: SetRow[]; before: SetRow[]; canEdit: boolean; owner: string; home: string; who?: string; tests: { label: string; value: string }[] }) {
  // Tapped-off moves have no numbers to look back at; they only count.
  const sets = all.filter((r) => exercise(r.exerciseKey).measure !== "check");
  const secs = session.finishedAt ? Math.round((new Date(session.finishedAt).getTime() - new Date(session.startedAt).getTime()) / 1000) : 0;
  const volume = sets.reduce((n, r) => n + (exercise(r.exerciseKey).measure === "load" ? (r.weight ?? 0) * (r.reps ?? 0) : 0), 0);
  const meters = sets.reduce((n, r) => n + (exercise(r.exerciseKey).measure === "distance" ? r.meters ?? 0 : 0), 0);
  const prs = sets.filter((r) => r.isPr);
  const forTime = isForTime(session);
  const groups = [...new Set(sets.map((r) => r.exOrder))].sort((a, b) => a - b).map((o) => sets.filter((r) => r.exOrder === o).sort((a, b) => a.setNo - b.setNo));

  return (
    <main className="mx-auto flex min-h-dvh max-w-[620px] flex-col gap-4 px-5 pb-14 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href={home} className="eyebrow">← Gym</Link>
      <InkCard className="p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#c5d3ce]">
          {owner} · {new Date(`${session.onDate}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" })}
        </p>
        <p className="display mt-1.5 text-[34px]">{session.title}</p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          <Stat label={forTime ? "Total" : "Time"} value={fmtTime(forTime ? sets.reduce((n, r) => n + (r.seconds ?? 0), 0) : secs)} />
          {volume > 0 ? <Stat label="Volume" value={`${Math.round(volume).toLocaleString()} lb`} /> : meters === 0 ? <Stat label="Sets" value={String(all.length)} /> : <Stat label="Distance" value={`${(meters / 1000).toFixed(1)} km`} />}
          <Stat label="PRs" value={String(prs.length)} volt={prs.length > 0} />
        </div>
        {session.feel ? <p className="mt-4 text-sm font-semibold text-[#c5d3ce]">Felt: <b className="text-white">{FEEL[session.feel]}</b>{session.notes ? ` · ${session.notes}` : ""}</p> : null}
      </InkCard>

      {tests.length > 0 && (
        <Card className="p-4">
          <p className="eyebrow">Test results</p>
          <div className="mt-2 grid grid-cols-2 gap-3">{tests.map((t) => <div key={t.label}><p className="display text-[24px]">{t.value}</p><p className="text-xs text-muted">{t.label}</p></div>)}</div>
        </Card>
      )}

      {all.length === 0 && <p className="text-sm font-semibold text-muted">No sets logged.</p>}
      {all.length > 0 && groups.length === 0 && <p className="text-sm font-semibold text-muted">{all.length} sets checked off.</p>}
      {groups.map((g) => {
        const ex = exercise(g[0].exerciseKey);
        const priorBest = Math.max(0, ...before.filter((r) => r.exerciseKey === ex.key).map((r) => e1rm(r.weight, r.reps)));
        const best = Math.max(...g.map((r) => e1rm(r.weight, r.reps)));
        return (
          <Card key={g[0].exOrder} className="p-4">
            <div className="flex items-baseline justify-between gap-2">
              <Link href={`/gym/lift/${encodeURIComponent(ex.key)}${who ? `?p=${who}` : ""}`} className="text-[15px] font-extrabold">{forTime ? `${g[0].exOrder + 1}. ` : ""}{ex.name}</Link>
              {best > 0 && <span className="text-xs font-bold text-muted">e1RM {Math.round(best)}{priorBest ? ` (best ${Math.round(Math.max(best, priorBest))})` : ""}</span>}
            </div>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {g.map((r) => (
                <li key={r.setNo} className={`rounded-[8px] px-2.5 py-1 text-xs font-bold ${r.isPr ? "bg-volt text-onvolt" : "bg-soft"}`}>
                  {line(r)}{r.isPr ? " · PR" : ""}
                </li>
              ))}
            </ul>
          </Card>
        );
      })}

      {canEdit && (
        <div className="flex gap-2">
          <form action={reopenSession.bind(null, session.id)} className="flex-1">
            <button className="w-full rounded-btn border border-line bg-card py-3 text-sm font-extrabold ">Edit sets</button>
          </form>
          <form action={discardSession.bind(null, session.id)}>
            <button className="rounded-btn px-4 py-3 text-sm font-bold text-muted">Delete</button>
          </form>
        </div>
      )}
    </main>
  );
}

function line(r: SetRow) {
  const ex = exercise(r.exerciseKey);
  switch (ex.measure) {
    case "load":
    case "body":
      return `${r.weight ? `${r.weight} x ` : ""}${r.reps ?? "-"}`;
    case "distance":
      return `${r.meters ? `${r.meters} m ` : ""}${fmtTime(r.seconds)}${r.meters && r.seconds && r.meters >= 200 ? ` (${paceOf(r.meters, r.seconds)})` : ""}`;
    case "carry":
      return `${r.weight ? `${r.weight} lb ` : ""}${r.meters ?? ""} m${r.seconds ? ` · ${fmtTime(r.seconds)}` : ""}`;
    case "check":
      return "Done";
    case "time":
      return fmtTime(r.seconds);
  }
}

function Stat({ label, value, volt = false }: { label: string; value: string; volt?: boolean }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a9ca1]">{label}</p>
      <p className={`display mt-1 text-[24px] ${volt ? "inline-block rounded-[6px] bg-volt px-2 text-onvolt" : ""}`}>{value}</p>
    </div>
  );
}
