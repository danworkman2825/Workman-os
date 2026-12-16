import Link from "next/link";
import { Avatar, Card } from "@/components/ui";
import { ReadAloudForm } from "@/app/read/parts";
import { bookPoints, FINISH_REWARD_LABEL, loadReading, readToMe, trailProgress, type FinishReward } from "@/lib/reading";
import type { Person } from "@/lib/types";
import { FinishRewardPick, RewardDone, ShelveButtons, TrailEditor } from "./reading-parts";

/** Parents: books to shelve (with the kid's tell-back), rewards owed, Read to Me for Rome, and the trail. */
export async function ReadingParents({ people, parent, data }: { people: Person[]; parent: Person; data?: ReturnType<typeof loadReading> }) {
  const { books, logs, trail, finishReward } = await (data ?? loadReading());
  const name = (id: string) => people.find((p) => p.id === id)?.displayName ?? "Someone";
  const toShelve = books.filter((b) => b.status === "finished");
  const owed = books.filter((b) => b.status === "shelved" && ((finishReward !== "points" && !b.rewardDoneAt) || (b.hasMovie && !b.movieDoneAt)));
  const littles = people.filter((p) => readToMe(p.role));
  const reading = books.filter((b) => b.status === "reading");
  const pr = trail ? trailProgress(trail, logs) : null;

  return (
    <Card className="px-4 py-4">
      <div id="books" className="flex items-baseline justify-between">
        <h2 className="display text-[24px]">Reading</h2>
        <Link href="/read" className="eyebrow">Reading club →</Link>
      </div>

      {toShelve.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No books to shelve. When a kid finishes one, their answers show up here.</p>
      ) : (
        <ul className="mt-2">
          {toShelve.map((b) => (
            <li key={b.id} className="border-t border-line py-3 first:border-0">
              <div className="flex items-center gap-3">
                <Avatar initials={people.find((p) => p.id === b.personId)?.initials ?? "?"} size={36} done />
                <div className="min-w-0">
                  <p className="font-extrabold leading-tight">{name(b.personId)} finished {b.title}</p>
                  <p className="text-[12px] font-semibold text-muted">
                    {b.totalPages ? `${b.totalPages} pages` : "Pages not set"}
                    {b.rating ? ` · rated it ${b.rating} of 5` : ""}
                  </p>
                </div>
              </div>
              {b.tellBest ? (
                <div className="mt-2 text-[14px] leading-snug">
                  <p><span className="font-bold text-muted">Best part: </span>&ldquo;{b.tellBest}&rdquo;</p>
                  <p className="mt-1"><span className="font-bold text-muted">On their team: </span>{b.tellTeam}</p>
                </div>
              ) : (
                <p className="mt-2 text-[13px] font-semibold text-muted">{name(b.personId)} hasn&apos;t told it back yet. It&apos;s waiting on their shelf screen, or ask them in person and shelve it.</p>
              )}
              <ShelveButtons bookId={b.id} points={bookPoints(b.totalPages)} kid={name(b.personId)} />
            </li>
          ))}
        </ul>
      )}

      {owed.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="eyebrow">Rewards earned</p>
          <ul>
            {owed.flatMap((b) => [
              finishReward !== "points" && !b.rewardDoneAt ? (
                <li key={`${b.id}r`} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-[14px] font-bold">{name(b.personId)}: {FINISH_REWARD_LABEL[finishReward]} <span className="font-semibold text-muted">· {b.title}</span></span>
                  <RewardDone bookId={b.id} which="reward" label="Done" />
                </li>
              ) : null,
              b.hasMovie && !b.movieDoneAt ? (
                <li key={`${b.id}m`} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-[14px] font-bold">{name(b.personId)}: watch the movie <span className="font-semibold text-muted">· {b.title}</span></span>
                  <RewardDone bookId={b.id} which="movie" label="Watched" />
                </li>
              ) : null,
            ])}
          </ul>
        </div>
      )}

      {littles.map((l) => (
        <div key={l.id} className="mt-4 border-t border-line pt-3">
          <p className="eyebrow mb-2">Read to {l.displayName} · {logs.filter((x) => x.personId === l.id && x.readTo).length} books so far</p>
          <ReadAloudForm
            listenerId={l.id}
            listenerName={l.displayName}
            readers={[parent, ...people.filter((p) => p.id !== parent.id && p.id !== l.id && p.role !== "kitchen" && p.role !== "guest" && p.role !== "little")].map((p) => ({ id: p.id, name: p.displayName }))}
          />
        </div>
      ))}

      {reading.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="eyebrow">Reading now</p>
          <ul>
            {reading.map((b) => (
              <li key={b.id} className="flex items-center gap-3 py-2">
                <Avatar initials={people.find((p) => p.id === b.personId)?.initials ?? "?"} size={30} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold">{b.title}</p>
                  {b.totalPages ? (
                    <div className="mt-1 h-[5px] overflow-hidden rounded bg-soft"><div className="h-full bg-ink" style={{ width: `${Math.min(100, (b.currentPage / b.totalPages) * 100)}%` }} /></div>
                  ) : null}
                </div>
                <span className="text-[12px] font-semibold text-muted">{b.totalPages ? `p. ${b.currentPage} of ${b.totalPages}` : `p. ${b.currentPage}`}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <p className="eyebrow mb-2">Reward for finishing a book</p>
        <FinishRewardPick value={finishReward} options={(Object.keys(FINISH_REWARD_LABEL) as FinishReward[]).map((id) => ({ id, label: FINISH_REWARD_LABEL[id] }))} />
        <p className="mt-2 text-[12px] font-semibold text-muted">Points come with every finished book either way. The movie unlocks only when the book has one.</p>
      </div>

      <div className="mt-4 border-t border-line pt-3">
        <p className="eyebrow">Family trail</p>
        {trail && pr ? (
          <p className="mt-1 text-[14px] font-bold">
            {trail.title}: {pr.minutes.toLocaleString("en-US")} of {trail.targetMinutes.toLocaleString("en-US")} min
            {pr.next ? <span className="font-semibold text-muted"> · next: {pr.next.reward}</span> : null}
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">No trail yet. Set one and every minute the kids read at home moves the family toward it.</p>
        )}
        <TrailEditor
          title={trail?.title ?? "Winter trail"}
          target={trail?.targetMinutes ?? 3000}
          checkpoints={(trail?.checkpoints ?? [{ at: 750, reward: "Pizza and game night" }, { at: 1500, reward: "Sledding and hot cocoa" }, { at: 3000, reward: "Family day out, kids plan it" }]).map((c) => `${c.at} ${c.reward}`).join("\n")}
        />
      </div>
    </Card>
  );
}
