import { isOnceAWeek } from "../jobs";
import { jobPicture, spoken, WORKOUT_PICTURE } from "../job-pictures";
import type { DayItem, Part } from "../types";
import { GAMES, seeded, shuffled, type GameId } from "./dinos";

/** One stop on the day's trail: a job (or the whole workout) and the game it opens. */
export type Stop = { id: string; title: string; say: string; picture: string; done: boolean; game: GameId; train: boolean };

const ORDER: Part[] = ["morning", "afternoon", "evening", "weekly"];
export const TRAIN_STOP = "train";

/**
 * Everything due today, in the order the day goes, with training as one last stop. Once-a-week jobs can wait, so they
 * aren't on it. The games are dealt out fresh each day and stay with their stop, whatever order the jobs get done in.
 */
export function trailFor(personId: string, today: string, items: DayItem[]): Stop[] {
  const due = items.filter((i) => !isOnceAWeek(i));
  const fit = due.filter((i) => i.fitness);
  const games = shuffled(GAMES, seeded(`${personId}:${today}`)).map((g) => g.id);
  const stops: Omit<Stop, "game">[] = ORDER.flatMap((part) => due.filter((i) => !i.fitness && i.part === part)).map((i) => ({
    id: i.id, title: i.title, say: spoken(i.title), picture: jobPicture(i.title), done: i.done, train: false,
  }));
  if (fit.length) stops.push({ id: TRAIN_STOP, title: "Workout", say: "Time for your workout", picture: WORKOUT_PICTURE, done: fit.every((i) => i.done), train: true });
  return stops.map((s, i) => ({ ...s, game: games[i % games.length] }));
}
