import "server-only";
import { todayISO } from "@/lib/dates";
import { gym } from "@/lib/gym/data";
import { exercise } from "@/lib/gym/library";
import { dayPlan, PHASE_LABEL, weekInfo } from "@/lib/gym/program";
import { sexHint } from "@/lib/gym/who";
import { mvscl } from "@/lib/mvscl";
import { fmt } from "@/lib/training/engine";
import { athleteFor } from "@/lib/training/load";
import { PILLAR_LABEL, type Person } from "@/lib/types";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/** Tools for the features other threads built: kids' training, the parents' gym, MVSCL habits. */

function who(ctx: ToolContext, input: Record<string, unknown>): Person {
  const ref = read.str(input, "person", 40);
  if (!ref) return ctx.speaker;
  const p = findPerson(ctx.people, ref);
  if (!p) throw new ToolInputError(`No one named "${ref}".`);
  if (p.id !== ctx.speaker.id && ctx.speaker.role !== "parent") throw new ToolInputError("You can only look at your own.");
  return p;
}

const training: AgentTool = {
  name: "get_training",
  status: "Checking the training plan",
  pillar: "vitality",
  description:
    "A kid's athletic training program (Leo's sprint and jump work for track, Rocky's, Goldie's, Rome's): this week, the next session with its drills, sessions done, and personal bests. Kids see their own; parents anyone's.",
  input_schema: { type: "object", properties: { person: { type: "string", description: "First name. Leave out for yourself." } }, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const p = who(ctx, input);
    const a = await athleteFor(p.id);
    if (!a) return { content: `${p.displayName} doesn't have a training plan yet. Parents can start one on the Train screen.` };
    const next = a.next;
    const drills = next ? next.blocks.flatMap((b) => b.items.map((i) => `${i.name} ${i.dose}`)).join("; ") : "";
    const bests = a.bests.filter((b) => b.best !== null).map((b) => `${b.metric.label} ${fmt(b.metric, b.best)}`).join(", ");
    return {
      content: [
        `${p.displayName}: ${a.program.title} (${a.program.sport}), week ${a.weekNo} of ${a.program.weeks.length}. ${a.doneThisWeek} of ${a.sessions.length} sessions done this week. Week streak: ${a.weekStreak}.`,
        a.doneToday.length ? `Done today: ${a.doneToday.map((s) => s.title).join(", ")}.` : "",
        a.daily ? `Every day: ${a.daily.session.title}, ${a.daily.session.minutes} min, ${a.daily.session.done ? "done today" : "not done yet today"}.` : "",
        next ? `Next session: ${next.title} (${next.focus}, about ${next.minutes} min). ${drills}.${next.swap ? ` No space or bad weather: ${next.swap}` : ""}` : "This week's sessions are all done.",
        bests ? `Personal bests: ${bests}.` : "",
        a.nextLevel ? `Next level: ${a.nextLevel.name} in ${a.nextLevel.inWeeks} week(s).` : "",
        "Sessions are started and logged on the Train screen.",
      ].filter(Boolean).join("\n"),
    };
  },
};

const workout: AgentTool = {
  name: "get_workout",
  status: "Pulling up the workout",
  pillar: "vitality",
  description: "Dad's or Mom's gym plan for a day (lifting plus Hyrox training): phase, the session, every exercise with sets and reps, and weeks to race.",
  input_schema: {
    type: "object",
    properties: {
      person: { type: "string", description: "Dad or Mom. Leave out for yourself." },
      date: { type: "string", description: 'YYYY-MM-DD, "today" or "tomorrow"' },
    },
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = who(ctx, input);
    if (p.role !== "parent") throw new ToolInputError("The gym plan is for Dad and Mom.");
    const raw = read.str(input, "date", 10) ?? "today";
    const date = raw === "today" ? todayISO() : raw === "tomorrow" ? new Date(Date.parse(`${todayISO()}T12:00:00Z`) + 864e5).toISOString().slice(0, 10) : raw;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ToolInputError("Use a date like 2026-12-18.");
    const profile = await gym.profile(p.id, sexHint(p));
    const wk = weekInfo(profile, date);
    const plan = dayPlan(profile, date);
    const lines = plan.blocks.map(
      (b) =>
        `${b.label}: ${b.items
          .map((i) => {
            const dose = i.meters ? `${i.sets}x${i.meters}m` : i.seconds ? `${i.sets}x${i.seconds}s` : `${i.sets}x${i.reps ?? ""}${i.repsTop ? `-${i.repsTop}` : ""}`;
            return `${exercise(i.key).name} ${dose}${i.pct ? ` @${Math.round(i.pct * 100)}%` : ""}${i.weightLb ? ` @${i.weightLb}lb` : ""}`;
          })
          .join(", ")}`,
    );
    return {
      content: [
        `${p.displayName}, ${date}: ${plan.title} (${plan.focus}, about ${plan.minutes} min). Week ${wk.week}, ${PHASE_LABEL[wk.phase]} phase${wk.deload ? ", deload" : ""}${wk.weeksToRace !== null ? `, ${wk.weeksToRace} weeks to the race` : ""}.`,
        ...lines,
        "Log it on the Gym screen.",
      ].join("\n"),
    };
  },
};

const habits: AgentTool = {
  name: "get_habits",
  status: "Checking MVSCL habits",
  description: "A person's MVSCL habits (one or more per pillar) and whether each is done today. Kids see their own; parents anyone's.",
  input_schema: { type: "object", properties: { person: { type: "string" } }, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const p = who(ctx, input);
    const today = todayISO();
    const [list, logs] = await Promise.all([mvscl.habits(p.id), mvscl.habitLogs(p.id, today)]);
    if (!list.length) return { content: `${p.displayName} has no MVSCL habits yet. They're set on the MVSCL screen.` };
    return { content: list.map((h) => `- [${logs.get(h.id)?.has(today) ? "x" : " "}] ${h.title} (${PILLAR_LABEL[h.pillar]}) [id ${h.id}]`).join("\n") };
  },
};

const markHabit: AgentTool = {
  name: "mark_habit",
  status: "Checking off a habit",
  description: "Mark one of your own MVSCL habits done (or not) for today. Get the id from get_habits.",
  input_schema: {
    type: "object",
    properties: { habit_id: { type: "string" }, done: { type: "boolean" } },
    required: ["habit_id", "done"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const id = read.str(input, "habit_id", 80);
    const h = (await mvscl.habits(ctx.speaker.id)).find((x) => x.id === id);
    if (!h) throw new ToolInputError("That isn't one of your habits. Call get_habits.");
    const done = read.bool(input, "done") ?? true;
    await mvscl.setHabitDone(h.id, todayISO(), done);
    return { content: `${h.title} marked ${done ? "done" : "not done"} today.`, summary: `${done ? "Checked off" : "Unchecked"} habit: ${h.title}` };
  },
};

export const featureTools: AgentTool[] = [training, workout, habits, markHabit];
