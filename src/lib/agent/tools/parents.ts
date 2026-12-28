import "server-only";
import { todayISO } from "@/lib/dates";
import { EXTRA_INFO, EXTRAS, features, setFeature, type Extra } from "@/lib/features";
import { family } from "@/lib/family";
import { DIVISION_LABEL, type Division } from "@/lib/gym/library";
import { gym } from "@/lib/gym/data";
import { addDays, MAIN_LIFT_LABEL, mondayOf, type MainLift, type Profile } from "@/lib/gym/program";
import { sexHint } from "@/lib/gym/who";
import { groupLines, lineLabel } from "@/lib/money";
import { mvscl } from "@/lib/mvscl";
import { notify } from "@/lib/push";
import { FINISH_REWARD_LABEL, reading, type Book, type FinishReward } from "@/lib/reading";
import { PARTS, whenLabel } from "@/lib/jobs";
import { store } from "@/lib/store";
import { PROGRAMS, programByKey } from "@/lib/training/programs";
import { training } from "@/lib/training/store";
import { dollars, JAR_LABEL, JARS, PILLAR_LABEL, PILLARS, type Bucket, type Part, type Person, type Pillar, type Split } from "@/lib/types";
import { daysProp, readDays } from "./core";
import { agentDb } from "../db";
import { fmtWhen } from "../time";
import { findPerson, read, ToolInputError, type AgentTool, type JsonSchema, type ToolContext, type ToolResult } from "../registry";

/**
 * The rest of the Parents screens as tools, so an outside agent signed in as a parent can do what a
 * parent can do with their thumbs: goals, jars, switches, training plans, habits, gym setup, books,
 * and kids' requests. Two things stay in the app on purpose: PINs, and the Apple ID password.
 */

type Input = Record<string, unknown>;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const obj = (properties: Record<string, unknown>, required: string[] = []): JsonSchema => ({ type: "object", properties, required, additionalProperties: false });
const personProp = { type: "string", description: "First name" };
const idProp = (from: string) => ({ type: "string", description: `From ${from}` });

/** A tool that acts right away. */
function direct(t: Pick<AgentTool, "name" | "status" | "description" | "input_schema" | "run">): AgentTool {
  return { ...t, access: { parent: "direct" } };
}
/** A tool that moves money or removes something: in the app's own chat, the parent taps Confirm first. */
function confirmed(t: Pick<AgentTool, "name" | "status" | "description" | "input_schema" | "run"> & Required<Pick<AgentTool, "preview">>): AgentTool {
  return { ...t, access: { parent: "confirm" } };
}
const did = (summary: string, extra = ""): ToolResult => ({ content: `${summary}.${extra}`, summary });

function someone(ctx: ToolContext, input: Input): Person {
  const p = findPerson(ctx.people, input.person);
  if (!p) throw new ToolInputError(`Say who with a first name. People: ${ctx.people.map((x) => x.displayName).join(", ")}.`);
  return p;
}
function kid(ctx: ToolContext, input: Input): Person {
  const p = someone(ctx, input);
  if (p.role === "parent") throw new ToolInputError("That one is for the kids, not Mom or Dad.");
  return p;
}
const nameOf = (ctx: ToolContext, id: string | null) => ctx.people.find((p) => p.id === id)?.displayName ?? "someone";

function pickFrom<T extends { id: string }>(list: T[], input: Input, key: string, from: string): T {
  const hit = list.find((x) => x.id === read.str(input, key, 80));
  if (!hit) throw new ToolInputError(`No match for that ${key}. Call ${from} for current ids.`);
  return hit;
}
function amount(input: Input): number {
  const n = read.num(input, "dollars");
  if (n === null || n <= 0 || n > 5000) throw new ToolInputError("dollars must be more than 0 and no more than 5000.");
  return Math.round(n * 100);
}
function isoDate(input: Input, key: string): string | null {
  const v = read.str(input, key, 10);
  if (!v) return null;
  if (v === "today") return todayISO();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw new ToolInputError(`Use a date like 2027-01-04 for ${key}.`);
  return v;
}

// ---------------------------------------------------------------- jobs and gigs

const listJobs = direct({
  name: "list_jobs",
  status: "Looking at every job",
  description: "Every responsibility that's set up, for one person or everyone, including ones not due today, with the days each is due. Gives the id that edit_job and remove_job need.",
  input_schema: obj({ person: { type: "string", description: "First name. Leave out for everyone." } }),
  async run(ctx, input) {
    const only = input.person === undefined ? null : someone(ctx, input);
    const list = (await store.responsibilities()).filter((r) => !only || r.personId === only.id);
    if (!list.length) return { content: "No jobs set up." };
    return {
      content: list
        .map((r) => `- ${nameOf(ctx, r.personId)}: ${r.title} (${whenLabel(r)}; ${PILLAR_LABEL[r.pillar]}${r.house ? "; house job" : ""}${r.fitness ? "; fitness job" : ""}) [id ${r.id}]`)
        .join("\n"),
    };
  },
});

const editJob = direct({
  name: "edit_job",
  status: "Changing the job",
  description: "Change a job that's already set up: its name, who it's for, time of day (part; weekly means any time of day), days, or whether it's a house job (shared, comes up on Draft day) or a fitness job (shows on the training page, still counts toward the day). Send only what changes. every_day: true clears set days.",
  input_schema: obj(
    { job_id: idProp("list_jobs"), title: { type: "string" }, person: personProp, part: { type: "string", enum: PARTS }, days: daysProp, every_day: { type: "boolean" }, house_job: { type: "boolean" }, fitness_job: { type: "boolean" } },
    ["job_id"],
  ),
  async run(ctx, input) {
    const r = pickFrom(await store.responsibilities(), input, "job_id", "list_jobs");
    const part = (read.str(input, "part") as Part | null) ?? r.part;
    if (!PARTS.includes(part)) throw new ToolInputError(`part must be one of ${PARTS.join(", ")}.`);
    const job = {
      title: read.str(input, "title", 80) ?? r.title,
      personId: input.person === undefined ? r.personId : kid(ctx, input).id,
      part,
      days: read.bool(input, "every_day") ? [0, 1, 2, 3, 4, 5, 6] : readDays(input) ?? r.days,
      house: read.bool(input, "house_job") ?? r.house,
      fitness: read.bool(input, "fitness_job") ?? r.fitness,
    };
    await store.editResponsibility(r.id, job);
    return did(`${job.title} is now ${nameOf(ctx, job.personId)}'s job, ${whenLabel(job)}`);
  },
});

const listRemovedJobs = direct({
  name: "list_removed_jobs",
  status: "Looking at removed jobs",
  description: "Jobs that were removed and can be brought back with restore_job.",
  input_schema: obj({}),
  async run(ctx) {
    const list = await store.removedResponsibilities();
    return { content: list.length ? list.map((r) => `- ${nameOf(ctx, r.personId)}: ${r.title} (${whenLabel(r)}) [id ${r.id}]`).join("\n") : "No removed jobs." };
  },
});

const restoreJob = direct({
  name: "restore_job",
  status: "Bringing the job back",
  description: "Bring back a removed job with the same kid, time and days.",
  input_schema: obj({ job_id: idProp("list_removed_jobs") }, ["job_id"]),
  async run(ctx, input) {
    const r = pickFrom(await store.removedResponsibilities(), input, "job_id", "list_removed_jobs");
    await store.restoreResponsibility(r.id);
    return did(`Brought back ${r.title} for ${nameOf(ctx, r.personId)}`);
  },
});

const GIG_STEPS = { claim: "claimed", done: "finished", release: "gave back" } as const;
const moveGig = direct({
  name: "move_gig",
  status: "Moving the gig along",
  description: "Move a gig for a kid: claim (they're taking it), done (they finished it, so it's ready for pay_gig) or release (put it back up for grabs).",
  input_schema: obj({ gig_id: idProp("list_gigs"), person: personProp, step: { type: "string", enum: Object.keys(GIG_STEPS) } }, ["gig_id", "person", "step"]),
  async run(ctx, input) {
    const p = kid(ctx, input);
    const gig = pickFrom(await family.gigs(), input, "gig_id", "list_gigs");
    const step = read.str(input, "step") as keyof typeof GIG_STEPS | null;
    if (!step || !(step in GIG_STEPS)) throw new ToolInputError("step must be claim, done or release.");
    if (step === "claim") {
      if (gig.status !== "open") throw new ToolInputError(`"${gig.title}" isn't open (it's ${gig.status}).`);
      if (gig.forPerson && gig.forPerson !== p.id) throw new ToolInputError(`"${gig.title}" is saved for ${nameOf(ctx, gig.forPerson)}.`);
    } else if (gig.status !== "claimed" || gig.claimedBy !== p.id) {
      throw new ToolInputError(`${p.displayName} isn't working on "${gig.title}" right now.`);
    }
    await family.gigStep(gig.id, p.id, step);
    return did(`${p.displayName} ${GIG_STEPS[step]} ${gig.title}`);
  },
});

// ---------------------------------------------------------------- points goals

const setPointsGoal = direct({
  name: "set_points_goal",
  status: "Setting the goal",
  description: "Set a kid's goal: a number of points (1 per job done) that earns a reward. This closes any goal they have now and starts the count over from today. About 50 points is a week of jobs.",
  input_schema: obj({ person: personProp, points: { type: "integer", minimum: 1, maximum: 5000 }, reward: { type: "string", description: "What they earn, under 80 characters" } }, ["person", "points", "reward"]),
  async run(ctx, input) {
    const p = kid(ctx, input);
    const reward = read.str(input, "reward", 80);
    const points = Math.round(read.num(input, "points") ?? 0);
    if (!reward || points < 1 || points > 5000) throw new ToolInputError("Need a reward and 1 to 5000 points.");
    const old = (await family.goals()).filter((g) => g.personId === p.id);
    for (const g of old) await family.closeGoal(g.id);
    await family.saveGoal({ personId: p.id, title: reward, detail: null, targetCents: null, pillar: null, targetPoints: points, reward });
    return did(`New goal for ${p.displayName}: ${points} points for ${reward}`, old.length ? ` Closed: ${old.map((g) => g.title).join(", ")}.` : "");
  },
});

const closeGoal = confirmed({
  name: "remove_goal",
  status: "Closing the goal",
  description: "Close a goal so it leaves the screens. Use when the reward has been given, or the goal isn't wanted anymore.",
  input_schema: obj({ goal_id: idProp("get_goals") }, ["goal_id"]),
  async preview(ctx, input) {
    const g = pickFrom(await family.goals(), input, "goal_id", "get_goals");
    return `Close ${g.personId ? `${nameOf(ctx, g.personId)}'s` : "the family"} goal "${g.title}"`;
  },
  async run(ctx, input) {
    const g = pickFrom(await family.goals(), input, "goal_id", "get_goals");
    await family.closeGoal(g.id);
    return did(`Closed ${g.personId ? `${nameOf(ctx, g.personId)}'s` : "the family"} goal: ${g.title}`);
  },
});

// ---------------------------------------------------------------- money jars

const moneyHistory = direct({
  name: "get_money_history",
  status: "Looking at recent money",
  description: "Recent money in and out of the kids' jars (gigs paid, paychecks, take-outs), plus how each kid's dollars split.",
  input_schema: obj({ person: { type: "string", description: "First name. Leave out for all kids." } }),
  async run(ctx, input) {
    const kids = input.person === undefined ? ctx.people.filter((p) => p.role !== "parent") : [kid(ctx, input)];
    const [lines, splits] = await Promise.all([family.ledger(200), family.splits(kids)]);
    const moves = groupLines(lines).filter((l) => kids.some((k) => k.id === l.personId)).slice(0, 25);
    return {
      content: [
        "Recent:",
        ...(moves.length ? moves.map((l) => `- ${fmtWhen(l.at)}, ${nameOf(ctx, l.personId)}: ${l.note} ${lineLabel(l)}`) : ["- Nothing yet."]),
        "How each dollar splits (percent):",
        ...kids.map((k) => `- ${k.displayName}: ${splitText(splits.get(k.id)!)}`),
      ].join("\n"),
    };
  },
});
const splitText = (s: Split) => `tithing ${s.tithing}, Fun ${s.fun}, Save ${s.save}, My Stuff ${s.stuff}; parents add ${s.match}% on My Stuff`;

function takeOutInput(ctx: ToolContext, input: Input) {
  const p = kid(ctx, input);
  const jar = read.str(input, "jar") as Bucket | null;
  const note = read.str(input, "what_for", 60);
  if (!jar || !(JARS as readonly string[]).includes(jar) || !note) throw new ToolInputError("Need a jar (fun, save or stuff) and what_for.");
  return { p, jar, note, cents: amount(input) };
}
const takeOut = confirmed({
  name: "take_out_money",
  status: "Taking money out of a jar",
  description: "Take money out of a kid's jar for something it paid for, like a sports fee out of My Stuff. This only updates the app's record; no real money moves.",
  input_schema: obj(
    { person: personProp, jar: { type: "string", enum: [...JARS], description: "fun, save, or stuff (My Stuff)" }, dollars: { type: "number" }, what_for: { type: "string", description: "The kid sees this" } },
    ["person", "jar", "dollars", "what_for"],
  ),
  async preview(ctx, input) {
    const x = takeOutInput(ctx, input);
    return `Take ${dollars(x.cents)} out of ${x.p.displayName}'s ${JAR_LABEL[x.jar]} jar for ${x.note}`;
  },
  async run(ctx, input) {
    const x = takeOutInput(ctx, input);
    const have = (await family.balances()).get(x.p.id)?.[x.jar] ?? 0;
    if (x.cents > have) throw new ToolInputError(`${x.p.displayName}'s ${JAR_LABEL[x.jar]} jar has ${dollars(have)}, so ${dollars(x.cents)} is too much.`);
    await family.takeOut(x.p.id, x.jar, x.cents, x.note);
    return did(`Took ${dollars(x.cents)} from ${x.p.displayName}'s ${JAR_LABEL[x.jar]} jar for ${x.note}`, ` ${dollars(have - x.cents)} left in it.`);
  },
});

const paycheck = confirmed({
  name: "pay_in_paycheck",
  status: "Logging the paycheck",
  description: "Log a paycheck from a kid's real job. It splits into their jars and the parents' match is added. Only updates the app's record.",
  input_schema: obj({ person: personProp, dollars: { type: "number" }, note: { type: "string", description: 'Default "Paycheck"' } }, ["person", "dollars"]),
  async preview(ctx, input) {
    return `Log a ${dollars(amount(input))} paycheck for ${kid(ctx, input).displayName}`;
  },
  async run(ctx, input) {
    const p = kid(ctx, input);
    const c = amount(input);
    await family.logPaycheck(p.id, c, read.str(input, "note", 80) ?? "Paycheck");
    return did(`Logged a ${dollars(c)} paycheck for ${p.displayName}`);
  },
});

const setSplit = direct({
  name: "set_money_split",
  status: "Changing the jar split",
  description: "Change how a kid's dollars split. tithing + fun + save + stuff must add up to 100. match is what parents add on top of My Stuff, in percent. Anything left out stays the same.",
  input_schema: obj(
    { person: personProp, ...Object.fromEntries(["tithing", "fun", "save", "stuff"].map((k) => [k, { type: "integer", minimum: 0, maximum: 100 }])), match: { type: "integer", minimum: 0, maximum: 200 } },
    ["person"],
  ),
  async run(ctx, input) {
    const p = kid(ctx, input);
    const now = (await family.splits([p])).get(p.id)!;
    const pct = (k: keyof Split, max: number) => {
      if (input[k] === undefined) return now[k];
      const n = read.num(input, k);
      if (n === null || n < 0 || n > max) throw new ToolInputError(`${k} must be 0 to ${max}.`);
      return Math.round(n);
    };
    const s: Split = { tithing: pct("tithing", 100), fun: pct("fun", 100), save: pct("save", 100), stuff: pct("stuff", 100), match: pct("match", 200) };
    const total = s.tithing + s.fun + s.save + s.stuff;
    if (total !== 100) throw new ToolInputError(`Those add up to ${total}, not 100. Now it's ${splitText(now)}.`);
    await family.setSplit(p.id, s);
    return did(`${p.displayName}'s split: ${splitText(s)}`);
  },
});

// ---------------------------------------------------------------- app switches

const getFeatures = direct({
  name: "get_features",
  status: "Checking what's switched on",
  description: "The app's extra features and whether each is on. Off means hidden, not deleted.",
  input_schema: obj({}),
  async run() {
    const on = await features();
    return { content: EXTRAS.map((k) => `- ${k}: ${on[k] ? "on" : "off"} (${EXTRA_INFO[k].label}: ${EXTRA_INFO[k].note})`).join("\n") };
  },
});

const switchFeature = direct({
  name: "set_feature",
  status: "Flipping the switch",
  description: "Switch an extra feature on or off for the whole family. Nothing is deleted when it's off.",
  input_schema: obj({ feature: { type: "string", enum: [...EXTRAS] }, on: { type: "boolean" } }, ["feature", "on"]),
  async run(_ctx, input) {
    const key = read.str(input, "feature") as Extra | null;
    const on = read.bool(input, "on");
    if (!key || !EXTRAS.includes(key) || on === null) throw new ToolInputError(`feature must be one of ${EXTRAS.join(", ")}, and on must be true or false.`);
    await setFeature(key, on);
    return did(`${EXTRA_INFO[key].label} is ${on ? "on" : "off"}`);
  },
});

// ---------------------------------------------------------------- kids' training plans

const trainingPlans = direct({
  name: "get_training_plans",
  status: "Checking the training plans",
  description: "The programs that exist, who is on which plan and on which days, and sessions logged in the last 14 days with the session_key that undo_training needs.",
  input_schema: obj({}),
  async run(ctx) {
    const [plans, logs] = await Promise.all([training.plans(), training.logs(addDays(todayISO(), -14))]);
    const active = plans.filter((p) => p.active);
    return {
      content: [
        "Programs:",
        ...PROGRAMS.map((p) => `- ${p.key}: ${p.title} (${p.sport})`),
        "Plans:",
        ...(active.length ? active.map((p) => `- ${nameOf(ctx, p.personId)}: ${programByKey(p.programKey)?.title ?? p.programKey}, week 1 began ${p.startedOn}, days ${p.days.map((d) => DAYS[d]).join(" ")} [plan id ${p.id}]`) : ["- None."]),
        "Logged lately:",
        ...(logs.length ? logs.map((l) => `- ${l.onDate}, ${nameOf(ctx, l.personId)}: effort ${l.effort ?? "?"}, body ${l.body ?? "?"} [session_key ${l.sessionKey}]`) : ["- Nothing."]),
      ].join("\n"),
    };
  },
});

const saveTrainingPlan = direct({
  name: "set_training_plan",
  status: "Setting the training plan",
  description: "Start or change a kid's training plan: program, start date (moves back to that week's Monday) and training days.",
  input_schema: obj(
    { person: personProp, program_key: idProp("get_training_plans"), start_on: { type: "string", description: "YYYY-MM-DD" }, days: { type: "array", minItems: 1, items: { type: "integer", minimum: 0, maximum: 6 }, description: "0=Sun to 6=Sat" } },
    ["person", "program_key", "start_on", "days"],
  ),
  async run(ctx, input) {
    const p = kid(ctx, input);
    const program = programByKey(read.str(input, "program_key", 60) ?? "");
    const start = isoDate(input, "start_on");
    const days = [...new Set((Array.isArray(input.days) ? input.days : []).filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (!program || !start || !days.length) throw new ToolInputError("Need a program_key from get_training_plans, start_on and at least one day (0-6).");
    const monday = mondayOf(start);
    await training.savePlan({ personId: p.id, programKey: program.key, startedOn: monday, days });
    return did(`${p.displayName}'s training: ${program.title}, week of ${monday}, ${days.map((d) => DAYS[d]).join(" ")}`);
  },
});

const stopTrainingPlan = confirmed({
  name: "stop_training_plan",
  status: "Stopping the training plan",
  description: "Stop a kid's training plan. Their logged sessions and bests are kept.",
  input_schema: obj({ plan_id: idProp("get_training_plans") }, ["plan_id"]),
  async preview(ctx, input) {
    return `Stop ${nameOf(ctx, pickFrom(await training.plans(), input, "plan_id", "get_training_plans").personId)}'s training plan`;
  },
  async run(ctx, input) {
    const plan = pickFrom(await training.plans(), input, "plan_id", "get_training_plans");
    await training.setPlanActive(plan.id, false);
    return did(`Stopped ${nameOf(ctx, plan.personId)}'s training plan`);
  },
});

async function loggedSession(ctx: ToolContext, input: Input) {
  const p = kid(ctx, input);
  const key = read.str(input, "session_key", 80);
  const log = (await training.logs(addDays(todayISO(), -200))).find((l) => l.personId === p.id && l.sessionKey === key);
  if (!log) throw new ToolInputError(`${p.displayName} has no logged session with that key. Call get_training_plans.`);
  return { p, log };
}
const undoTraining = confirmed({
  name: "undo_training",
  status: "Taking back a training log",
  description: "Take back a training session that was logged by mistake, along with any test results logged with it.",
  input_schema: obj({ person: personProp, session_key: idProp("get_training_plans") }, ["person", "session_key"]),
  async preview(ctx, input) {
    const { p, log } = await loggedSession(ctx, input);
    return `Take back ${p.displayName}'s training from ${log.onDate}`;
  },
  async run(ctx, input) {
    const { p, log } = await loggedSession(ctx, input);
    await training.undoSession(log.planId, log.sessionKey);
    return did(`Took back ${p.displayName}'s training from ${log.onDate}`);
  },
});

// ---------------------------------------------------------------- habits

const addHabit = direct({
  name: "add_habit",
  status: "Adding a habit",
  description: "Add a daily MVSCL habit for someone, under one pillar.",
  input_schema: obj({ person: personProp, title: { type: "string" }, pillar: { type: "string", enum: [...PILLARS] } }, ["person", "title", "pillar"]),
  async run(ctx, input) {
    const p = someone(ctx, input);
    const title = read.str(input, "title", 80);
    const pillar = read.str(input, "pillar") as Pillar | null;
    if (!title || !pillar || !PILLARS.includes(pillar)) throw new ToolInputError("Need a title and a pillar.");
    await mvscl.addHabit({ personId: p.id, pillar, title });
    return did(`New habit for ${p.displayName}: ${title} (${PILLAR_LABEL[pillar]})`);
  },
});

const removeHabit = confirmed({
  name: "remove_habit",
  status: "Removing a habit",
  description: "Take a habit off someone's list.",
  input_schema: obj({ person: personProp, habit_id: idProp("get_habits") }, ["person", "habit_id"]),
  async preview(ctx, input) {
    const p = someone(ctx, input);
    return `Remove ${p.displayName}'s habit "${pickFrom(await mvscl.habits(p.id), input, "habit_id", "get_habits").title}"`;
  },
  async run(ctx, input) {
    const p = someone(ctx, input);
    const h = pickFrom(await mvscl.habits(p.id), input, "habit_id", "get_habits");
    await mvscl.removeHabit(h.id);
    return did(`Removed ${p.displayName}'s habit: ${h.title}`);
  },
});

// ---------------------------------------------------------------- the parents' gym

const LIFTS = Object.keys(MAIN_LIFT_LABEL) as MainLift[];
function parentOf(ctx: ToolContext, input: Input): Person {
  const p = input.person === undefined ? ctx.speaker : someone(ctx, input);
  if (p.role !== "parent") throw new ToolInputError("The gym plan is for Dad and Mom.");
  return p;
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const profileText = (p: Profile) =>
  `started ${p.startOn}, race ${p.raceOn ? `${p.raceName ?? "Hyrox"} on ${p.raceOn}` : "not set"} (${DIVISION_LABEL[p.division]}), 5k ${p.fiveKs ? clock(p.fiveKs) : "not set"}, training maxes ${LIFTS.map((k) => `${MAIN_LIFT_LABEL[k]} ${p.tm[k] ?? "not set"}`).join(", ")}`;

const gymSettings = direct({
  name: "get_gym_settings",
  status: "Checking the gym setup",
  description: "Dad's or Mom's gym plan settings (start date, race, 5k time, training maxes) and the last 14 days of gym sessions with ids.",
  input_schema: obj({ person: { type: "string", description: "Leave out for yourself" } }),
  async run(ctx, input) {
    const p = parentOf(ctx, input);
    const [profile, sessions] = await Promise.all([gym.profile(p.id, sexHint(p)), gym.sessions([p.id], addDays(todayISO(), -14))]);
    return { content: [`${p.displayName}: ${profileText(profile)}.`, ...sessions.map((s) => `- ${s.onDate}: ${s.title} (${s.status}) [session id ${s.id}]`)].join("\n") };
  },
});

const setGymSettings = direct({
  name: "set_gym_settings",
  status: "Updating the gym setup",
  description: "Change Dad's or Mom's gym plan settings. Anything left out stays the same. Changing start_on moves which week of the plan they're in.",
  input_schema: obj({
    person: { type: "string", description: "Leave out for yourself" },
    start_on: { type: "string", description: "YYYY-MM-DD, moves back to that week's Monday" },
    race_on: { type: "string", description: 'YYYY-MM-DD, or "none" to clear the race' },
    race_name: { type: "string" },
    division: { type: "string", enum: Object.keys(DIVISION_LABEL) },
    five_k: { type: "string", description: "mm:ss, between 10:00 and 80:00" },
    ...Object.fromEntries(LIFTS.map((k) => [`${k}_max`, { type: "number", description: `${MAIN_LIFT_LABEL[k]} training max, pounds` }])),
  }),
  async run(ctx, input) {
    const p = parentOf(ctx, input);
    const now = await gym.profile(p.id, sexHint(p));
    const next: Profile = { ...now, tm: { ...now.tm } };
    const start = isoDate(input, "start_on");
    if (start) next.startOn = mondayOf(start);
    if (read.str(input, "race_on") === "none") Object.assign(next, { raceOn: null, raceName: null });
    else next.raceOn = isoDate(input, "race_on") ?? now.raceOn;
    next.raceName = read.str(input, "race_name", 80) ?? next.raceName;
    const division = read.str(input, "division") as Division | null;
    if (division) {
      if (!(division in DIVISION_LABEL)) throw new ToolInputError(`division must be one of ${Object.keys(DIVISION_LABEL).join(", ")}.`);
      next.division = division;
    }
    const five = read.str(input, "five_k", 8);
    if (five) {
      const m = five.match(/^(\d{1,2}):([0-5]\d)$/);
      const s = m ? Number(m[1]) * 60 + Number(m[2]) : 0;
      if (s < 600 || s > 4800) throw new ToolInputError("five_k must be mm:ss, between 10:00 and 80:00.");
      next.fiveKs = s;
    }
    for (const k of LIFTS) {
      if (input[`${k}_max`] === undefined) continue;
      const n = read.num(input, `${k}_max`);
      if (n === null || n <= 0 || n > 1500) throw new ToolInputError(`${k}_max must be pounds, up to 1500.`);
      next.tm[k] = Math.round(n);
    }
    await gym.saveProfile(next);
    return did(`Updated ${p.displayName}'s gym setup`, ` Now: ${profileText(next)}.`);
  },
});

async function gymSession(ctx: ToolContext, input: Input) {
  const parents = ctx.people.filter((p) => p.role === "parent").map((p) => p.id);
  const hit = await gym.session(read.str(input, "session_id", 80) ?? "").catch(() => null);
  if (!hit || !parents.includes(hit.session.personId)) throw new ToolInputError("No gym session with that id. Call get_gym_settings.");
  return hit;
}
const removeGymSession = confirmed({
  name: "remove_gym_session",
  status: "Removing a gym session",
  description: "Delete a gym session and every set logged in it. Can't be undone.",
  input_schema: obj({ session_id: idProp("get_gym_settings") }, ["session_id"]),
  async preview(ctx, input) {
    const { session: s, sets } = await gymSession(ctx, input);
    return `Delete ${nameOf(ctx, s.personId)}'s "${s.title}" from ${s.onDate} (${sets.length} sets)`;
  },
  async run(ctx, input) {
    const { session: s, sets } = await gymSession(ctx, input);
    await gym.remove(s.id);
    return did(`Deleted ${nameOf(ctx, s.personId)}'s "${s.title}" from ${s.onDate} (${sets.length} sets)`);
  },
});

// ---------------------------------------------------------------- books

async function book(ctx: ToolContext, input: Input): Promise<Book> {
  const p = someone(ctx, input);
  const title = read.str(input, "title", 120)?.toLowerCase();
  const mine = (await reading.books()).filter((b) => b.personId === p.id);
  const exact = mine.filter((b) => b.title.toLowerCase() === title);
  const hits = exact.length ? exact : mine.filter((b) => title && b.title.toLowerCase().includes(title));
  if (hits.length !== 1) throw new ToolInputError(`${hits.length ? "More than one book matches" : "No book matches"}. ${p.displayName}'s books: ${mine.map((b) => b.title).join("; ") || "none"}.`);
  return hits[0];
}
const bookProps = { person: personProp, title: { type: "string", description: "The book's title" } };

const removeBook = confirmed({
  name: "remove_book",
  status: "Taking a book off the list",
  description: "Take a book off someone's reading list or shelf.",
  input_schema: obj(bookProps, ["person", "title"]),
  async preview(ctx, input) {
    const b = await book(ctx, input);
    return `Remove "${b.title}" from ${nameOf(ctx, b.personId)}'s books`;
  },
  async run(ctx, input) {
    const b = await book(ctx, input);
    await reading.removeBook(b.id);
    return did(`Removed "${b.title}" from ${nameOf(ctx, b.personId)}'s books`);
  },
});

const bookReward = direct({
  name: "mark_book_reward",
  status: "Checking off the book reward",
  description: "Mark a finished book's reward (or its movie night) as given, or not given yet.",
  input_schema: obj({ ...bookProps, which: { type: "string", enum: ["reward", "movie"] }, given: { type: "boolean", description: "Default true" } }, ["person", "title", "which"]),
  async run(ctx, input) {
    const b = await book(ctx, input);
    if (b.status !== "shelved") throw new ToolInputError(`"${b.title}" isn't on the shelf yet. Use shelve_book first.`);
    const which = read.str(input, "which");
    if (which !== "reward" && which !== "movie") throw new ToolInputError("which must be reward or movie.");
    const given = read.bool(input, "given") ?? true;
    await reading.markReward(b.id, which, given);
    return did(`${which === "movie" ? "Movie" : "Reward"} for "${b.title}" marked ${given ? "given" : "not given"}`);
  },
});

const finishReward = direct({
  name: "set_finish_reward",
  status: "Setting the reading reward",
  description: `What a kid earns for finishing a book: ${Object.entries(FINISH_REWARD_LABEL).map(([k, v]) => `${k} (${v})`).join(", ")}.`,
  input_schema: obj({ reward: { type: "string", enum: Object.keys(FINISH_REWARD_LABEL) } }, ["reward"]),
  async run(_ctx, input) {
    const r = read.str(input, "reward") as FinishReward | null;
    if (!r || !(r in FINISH_REWARD_LABEL)) throw new ToolInputError(`reward must be one of ${Object.keys(FINISH_REWARD_LABEL).join(", ")}.`);
    await reading.setFinishReward(r);
    return did(`Finishing a book now earns: ${FINISH_REWARD_LABEL[r]}`);
  },
});

const askAboutBook = direct({
  name: "ask_about_book",
  status: "Asking about the book",
  description: "Nudge a kid's phone that you'd like to hear about a book, instead of shelving it yet.",
  input_schema: obj(bookProps, ["person", "title"]),
  async run(ctx, input) {
    const b = await book(ctx, input);
    await notify([b.personId], { title: `${ctx.speaker.displayName} wants to hear about ${b.title}`, body: "Find them and tell them your favorite part.", url: "/" });
    return did(`Asked ${nameOf(ctx, b.personId)} about ${b.title}`);
  },
});

// ---------------------------------------------------------------- kids' requests and the log

const listRequests = direct({
  name: "list_requests",
  status: "Checking what the kids asked for",
  description: "Things the kids asked Mom and Dad for that are still waiting for an answer. Prize asks are in get_prizes.",
  input_schema: obj({}),
  async run(ctx) {
    const open = await agentDb.requests("open");
    if (!open.length) return { content: "No requests waiting." };
    return { content: open.map((r) => `- ${nameOf(ctx, r.fromPerson)}, ${fmtWhen(r.createdAt)}: ${r.summary}${r.payload.tool ? "" : " (a message, nothing to approve)"} [request id ${r.id}]`).join("\n") };
  },
});

const answerRequest = direct({
  name: "answer_request",
  status: "Answering the request",
  description: "Say yes or not this time to a kid's request. Yes does what they asked for (adds the goal, gig or event). The kid gets a note either way.",
  input_schema: obj({ request_id: idProp("list_requests"), yes: { type: "boolean" } }, ["request_id", "yes"]),
  async run(_ctx, input) {
    const yes = read.bool(input, "yes");
    const id = read.str(input, "request_id", 80);
    if (!id || yes === null) throw new ToolInputError("Need request_id and yes (true or false).");
    // Loaded here because that file reads the full tool list, which includes this one.
    const { decideRequest } = await import("@/app/jarvis/actions");
    const res = await decideRequest(id, yes);
    if (!res.ok) throw new ToolInputError(res.message);
    return did(`${yes ? "Said yes" : "Said not this time"}: ${res.summary}`);
  },
});

const changeLog = direct({
  name: "get_agent_log",
  status: "Checking what agents changed",
  description: "The last changes made by connected agents: what, when, for which parent and from which app. Read this first to see what another agent already did.",
  input_schema: obj({ limit: { type: "integer", minimum: 1, maximum: 100, description: "Default 25" } }),
  async run(ctx, input) {
    const n = Math.min(100, Math.max(1, Math.round(read.num(input, "limit") ?? 25)));
    const list = await agentDb.recentActions(n);
    return { content: list.length ? list.map((a) => `- ${fmtWhen(a.createdAt)}, ${nameOf(ctx, a.personId)}: ${a.summary} (${a.status})`).join("\n") : "Nothing yet." };
  },
});

export const parentTools: AgentTool[] = [
  listJobs, editJob, listRemovedJobs, restoreJob, moveGig, setPointsGoal, closeGoal,
  moneyHistory, takeOut, paycheck, setSplit,
  getFeatures, switchFeature,
  trainingPlans, saveTrainingPlan, stopTrainingPlan, undoTraining,
  addHabit, removeHabit,
  gymSettings, setGymSettings, removeGymSession,
  removeBook, bookReward, finishReward, askAboutBook,
  listRequests, answerRequest, changeLog,
];
