import "server-only";
import { addHomework, checkHomework, noHomeworkToday, removeHomework, setHomeworkDone } from "@/app/homework-actions";
import { answerPrize, askForPrize } from "@/app/prize-actions";
import { logTraining } from "@/app/train/actions";
import { todayISO, weekStartISO } from "@/lib/dates";
import { gym } from "@/lib/gym/data";
import { exercise, EXERCISES } from "@/lib/gym/library";
import { dayPlan } from "@/lib/gym/program";
import { bestE1rm, itemsFor } from "@/lib/gym/progress";
import { sexHint } from "@/lib/gym/who";
import { homework, homeworkDone, hasHomework } from "@/lib/homework";
import { addDays, moodTrend, mvscl, questionFor, RATING_LABEL, type Rating } from "@/lib/mvscl";
import { prizes } from "@/lib/prizes";
import { notify } from "@/lib/push";
import { athleteFor } from "@/lib/training/load";
import { PILLAR_LABEL, PILLARS, type Person, type Pillar } from "@/lib/types";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/**
 * The rest of the app, so Jarvis and the parents' MCP connector can reach everything:
 * prizes and points, homework, gym logging and lift history, kids' training logs,
 * Sunday check-ins and the family pulse (mood trends).
 */

function person(ctx: ToolContext, input: Record<string, unknown>, key = "person"): Person {
  const ref = read.str(input, key, 40);
  if (!ref) return ctx.speaker;
  const p = findPerson(ctx.people, ref);
  if (!p) throw new ToolInputError(`No one named "${ref}".`);
  if (p.id !== ctx.speaker.id && ctx.speaker.role !== "parent") throw new ToolInputError("You can only do that for yourself.");
  return p;
}
const name = (ctx: ToolContext, id: string | null) => ctx.people.find((p) => p.id === id)?.displayName ?? "Someone";
const personProp = { person: { type: "string", description: "First name. Leave out for yourself." } };

// ---------- Prizes and points ----------
const getPrizes: AgentTool = {
  name: "get_prizes",
  status: "Checking the prize store",
  pillar: "character",
  description: "The prize store: prizes with their point cost, each kid's points (and points on hold for asks), and prize asks waiting for a parent's answer. Kids see their own points.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx) {
    const [list, bal, asks] = await Promise.all([prizes.prizes(), prizes.balances(), prizes.asks()]);
    const parent = ctx.speaker.role === "parent";
    const forMe = (z: { forPerson: string | null }) => parent || !z.forPerson || z.forPerson === ctx.speaker.id;
    const kids = ctx.people.filter((p) => p.role !== "parent" && (parent || p.id === ctx.speaker.id));
    const open = asks.filter((a) => a.status === "asked" && (parent || a.personId === ctx.speaker.id));
    return {
      content: [
        "Prizes:",
        ...list.filter(forMe).map((z) => `- ${z.title}: ${z.cost} pts${z.forPerson ? ` (only ${name(ctx, z.forPerson)})` : ""} [id ${z.id}]`),
        "Points:",
        ...kids.map((k) => {
          const b = bal.get(k.id) ?? { points: 0, held: 0 };
          return `- ${k.displayName}: ${b.points} pts${b.held ? ` (${b.held} on hold)` : ""}`;
        }),
        open.length ? "Waiting for a parent:" : "No prize asks waiting.",
        ...open.map((a) => `- ${name(ctx, a.personId)} wants ${a.title} (${a.cost} pts) [ask id ${a.id}]`),
      ].join("\n"),
    };
  },
};

const askPrize: AgentTool = {
  name: "ask_for_prize",
  status: "Asking for a prize",
  pillar: "character",
  description: "Spend your points on a prize. It holds the points and asks Mom and Dad, who say yes or not today. Get the prize id from get_prizes.",
  input_schema: { type: "object", properties: { prize_id: { type: "string" } }, required: ["prize_id"], additionalProperties: false },
  access: { teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const id = read.str(input, "prize_id", 80);
    const z = (await prizes.prizes()).find((p) => p.id === id);
    if (!z) throw new ToolInputError("No prize with that id. Call get_prizes.");
    const res = await askForPrize(z.id, ctx.speaker.id);
    if (!res.ok) return { content: res.message, isError: true };
    return { content: `Asked for ${z.title}. ${z.cost} points are on hold until Mom or Dad answer.`, summary: `Asked for a prize: ${z.title}` };
  },
};

const answerPrizeAsk: AgentTool = {
  name: "answer_prize",
  status: "Answering a prize ask",
  pillar: "character",
  description: "Say yes or not today to a kid's prize ask. Not today gives the points back. Get the ask id from get_prizes.",
  input_schema: { type: "object", properties: { ask_id: { type: "string" }, yes: { type: "boolean" } }, required: ["ask_id", "yes"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const id = read.str(input, "ask_id", 80);
    const ask = (await prizes.asks()).find((a) => a.id === id && a.status === "asked");
    if (!ask) throw new ToolInputError("No open prize ask with that id. Call get_prizes.");
    const yes = read.bool(input, "yes") ?? false;
    await answerPrize(ask.id, yes);
    const line = `${yes ? "Yes" : "Not today"} to ${name(ctx, ask.personId)}: ${ask.title}`;
    return { content: `${line}.`, summary: line };
  },
};

const addPrize: AgentTool = {
  name: "add_prize",
  status: "Adding a prize",
  pillar: "character",
  description: "Add a prize to the store with a point cost, optionally only for one kid.",
  input_schema: {
    type: "object",
    properties: { title: { type: "string" }, cost: { type: "integer", minimum: 1, maximum: 10000 }, only_for: { type: "string", description: "First name, or leave out for everyone" } },
    required: ["title", "cost"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const title = read.str(input, "title", 80);
    const cost = Math.round(read.num(input, "cost") ?? 0);
    if (!title || !(cost > 0 && cost <= 10000)) throw new ToolInputError("Give a title and a cost from 1 to 10000 points.");
    const forRef = read.str(input, "only_for", 40);
    const forP = forRef ? findPerson(ctx.people, forRef) : null;
    if (forRef && !forP) throw new ToolInputError(`No one named "${forRef}".`);
    await prizes.addPrize({ title, cost, forPerson: forP?.id ?? null });
    return { content: `Added prize ${title} for ${cost} points${forP ? ` (only ${forP.displayName})` : ""}.`, summary: `New prize: ${title}, ${cost} pts` };
  },
};

const removePrize: AgentTool = {
  name: "remove_prize",
  status: "Removing a prize",
  pillar: "character",
  description: "Take a prize out of the store. Get the id from get_prizes.",
  input_schema: { type: "object", properties: { prize_id: { type: "string" } }, required: ["prize_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    const z = (await prizes.prizes()).find((p) => p.id === read.str(input, "prize_id", 80));
    return z ? `Remove the prize "${z.title}" (${z.cost} pts)` : "Remove that prize";
  },
  async run(_ctx, input) {
    const z = (await prizes.prizes()).find((p) => p.id === read.str(input, "prize_id", 80));
    if (!z) throw new ToolInputError("No prize with that id. Call get_prizes.");
    await prizes.removePrize(z.id);
    return { content: `Removed ${z.title}.`, summary: `Removed prize: ${z.title}` };
  },
};

const givePoints: AgentTool = {
  name: "give_points",
  status: "Giving points",
  pillar: "character",
  description: "Give a kid points (or take some back with a negative number), with a short reason they'll see.",
  input_schema: {
    type: "object",
    properties: { person: { type: "string" }, points: { type: "integer", minimum: -1000, maximum: 1000 }, reason: { type: "string" } },
    required: ["person", "points"],
    additionalProperties: false,
  },
  access: { parent: "confirm" },
  async preview(ctx, input) {
    const p = findPerson(ctx.people, input.person);
    const n = Math.round(read.num(input, "points") ?? 0);
    return `${n >= 0 ? "Give" : "Take"} ${Math.abs(n)} points ${n >= 0 ? "to" : "from"} ${p?.displayName ?? "?"}${read.str(input, "reason", 80) ? `: ${read.str(input, "reason", 80)}` : ""}`;
  },
  async run(ctx, input) {
    const p = findPerson(ctx.people, input.person);
    if (!p || p.role === "parent") throw new ToolInputError("Name one of the kids.");
    const n = Math.round(read.num(input, "points") ?? 0);
    if (!n || Math.abs(n) > 1000) throw new ToolInputError("Points must be between -1000 and 1000, not 0.");
    const reason = read.str(input, "reason", 80) ?? "From Mom and Dad";
    await prizes.give(p.id, n, reason);
    if (n > 0) await notify([p.id], { title: `+${n} points`, body: reason, url: "/" }).catch(() => {});
    const line = `${n > 0 ? "+" : ""}${n} points for ${p.displayName}: ${reason}`;
    return { content: `${line}.`, summary: line };
  },
};

// ---------- Homework ----------
const getHomework: AgentTool = {
  name: "get_homework",
  status: "Checking homework",
  pillar: "mind",
  description: "Homework for the school-age kids (Leo, Rocky, Goldie): what's open, what's done today, 'no homework today', and whether a parent checked it.",
  input_schema: { type: "object", properties: personProp, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const today = todayISO();
    const since = addDays(today, -7);
    const one = read.str(input, "person", 40) ? person(ctx, input) : ctx.speaker.role === "parent" ? null : ctx.speaker;
    const kids = (one ? [one] : ctx.people).filter(hasHomework);
    if (!kids.length) return { content: "Homework is tracked for Leo, Rocky and Goldie." };
    const [items, days] = await Promise.all([homework.items(since), homework.days(since)]);
    return {
      content: kids
        .map((k) => {
          const mine = items.filter((i) => i.personId === k.id && (!i.done || i.onDate === today));
          const day = days.find((d) => d.personId === k.id && d.onDate === today);
          const head = `${k.displayName}: ${homeworkDone(k.id, items, days, today) ? "done for today" : "not done yet"}${day?.noHomework ? " (said no homework today)" : ""}${day?.checkedBy ? `, checked by ${name(ctx, day.checkedBy)}` : ""}`;
          return [head, ...mine.map((i) => `  - [${i.done ? "x" : " "}] ${i.subject}${i.detail ? `: ${i.detail}` : ""}${i.dueOn ? ` (due ${i.dueOn})` : ""} [id ${i.id}]`)].join("\n");
        })
        .join("\n"),
    };
  },
};

const addHw: AgentTool = {
  name: "add_homework",
  status: "Writing down homework",
  pillar: "mind",
  description: "Write down a homework item (subject and what to do).",
  input_schema: { type: "object", properties: { ...personProp, subject: { type: "string" }, detail: { type: "string" } }, required: ["subject"], additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    if (!hasHomework(p)) throw new ToolInputError("Homework is tracked for Leo, Rocky and Goldie.");
    const subject = read.str(input, "subject", 60);
    if (!subject) throw new ToolInputError("What subject?");
    await addHomework(p.id, subject, read.str(input, "detail", 200) ?? "");
    return { content: `Wrote down ${subject} for ${p.displayName}.`, summary: `Homework for ${p.displayName}: ${subject}` };
  },
};

const doneHw: AgentTool = {
  name: "mark_homework",
  status: "Checking off homework",
  pillar: "mind",
  description: "Mark a homework item done or not done. Get the id from get_homework.",
  input_schema: { type: "object", properties: { homework_id: { type: "string" }, done: { type: "boolean" } }, required: ["homework_id"], additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const id = read.str(input, "homework_id", 80);
    const item = (await homework.items("1970-01-01")).find((i) => i.id === id);
    if (!item) throw new ToolInputError("No homework with that id. Call get_homework.");
    if (item.personId !== ctx.speaker.id && ctx.speaker.role !== "parent") throw new ToolInputError("That's not your homework.");
    const done = read.bool(input, "done") ?? true;
    await setHomeworkDone(item.id, done);
    return { content: `${item.subject} marked ${done ? "done" : "not done"}.`, summary: `${done ? "Finished" : "Reopened"} homework: ${item.subject}` };
  },
};

const removeHw: AgentTool = {
  name: "remove_homework",
  status: "Taking homework off the list",
  pillar: "mind",
  description: "Take a homework item off the list, for one written down by mistake. It can't be brought back. Get the id from get_homework. The parent taps Confirm first.",
  input_schema: { type: "object", properties: { homework_id: { type: "string" } }, required: ["homework_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(ctx, input) {
    const item = await homeworkItem(input);
    return `Take "${item.subject}" off ${name(ctx, item.personId)}'s homework`;
  },
  async run(ctx, input) {
    const item = await homeworkItem(input);
    await removeHomework(item.id);
    return { content: `Took ${item.subject} off ${name(ctx, item.personId)}'s homework.`, summary: `Removed homework for ${name(ctx, item.personId)}: ${item.subject}` };
  },
};
async function homeworkItem(input: Record<string, unknown>) {
  const item = (await homework.items("1970-01-01")).find((i) => i.id === read.str(input, "homework_id", 80));
  if (!item) throw new ToolInputError("No homework with that id. Call get_homework.");
  return item;
}

const noHw: AgentTool = {
  name: "no_homework_today",
  status: "Saving no homework",
  pillar: "mind",
  description: "Say there's no homework today (or undo that).",
  input_schema: { type: "object", properties: { ...personProp, none: { type: "boolean", description: "true = no homework today. Default true." } }, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    if (!hasHomework(p)) throw new ToolInputError("Homework is tracked for Leo, Rocky and Goldie.");
    const none = read.bool(input, "none") ?? true;
    await noHomeworkToday(p.id, none);
    return { content: none ? `${p.displayName}: no homework today.` : `Cleared "no homework" for ${p.displayName}.`, summary: none ? `${p.displayName}: no homework today` : undefined };
  },
};

const checkHw: AgentTool = {
  name: "check_homework",
  status: "Signing off homework",
  pillar: "mind",
  description: "A parent signs off today's homework for a kid after looking it over. The kid gets a note.",
  input_schema: { type: "object", properties: { person: { type: "string" }, checked: { type: "boolean" } }, required: ["person"], additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = findPerson(ctx.people, input.person);
    if (!p || !hasHomework(p)) throw new ToolInputError("Name Leo, Rocky or Goldie.");
    const checked = read.bool(input, "checked") ?? true;
    await checkHomework(p.id, checked);
    return { content: `${p.displayName}'s homework ${checked ? "checked" : "unchecked"}.`, summary: checked ? `Checked ${p.displayName}'s homework` : undefined };
  },
};

// ---------- Gym: log sets, finish, history ----------
function findExercise(ref: string) {
  const k = ref.trim().toLowerCase();
  return EXERCISES.find((e) => e.key === k || e.name.toLowerCase() === k) ?? EXERCISES.find((e) => e.name.toLowerCase().includes(k)) ?? null;
}

async function todaysSession(p: Person) {
  const today = todayISO();
  const mine = (await gym.sessions([p.id], today)).filter((s) => s.onDate === today);
  const open = mine.find((s) => s.status === "active");
  if (open) return open;
  const profile = await gym.profile(p.id, sexHint(p));
  const plan = dayPlan(profile, today);
  const id = await gym.start({ personId: p.id, onDate: today, planKey: plan.key, title: plan.title, kind: plan.kind, items: itemsFor(plan, profile, await gym.history(p.id)) });
  return (await gym.session(id))!.session;
}

const logSet: AgentTool = {
  name: "log_gym_sets",
  status: "Logging sets",
  pillar: "vitality",
  description:
    "Log one or more sets of an exercise to your gym session today (starts today's planned session if none is open). Weight in pounds. For runs and Hyrox stations use meters and/or seconds. Says when a set is a PR.",
  input_schema: {
    type: "object",
    properties: {
      exercise: { type: "string", description: 'Exercise name, e.g. "Back squat", "Sled push", "Wall balls"' },
      sets: {
        type: "array",
        minItems: 1,
        maxItems: 12,
        items: {
          type: "object",
          properties: { weight: { type: "number" }, reps: { type: "integer" }, meters: { type: "number" }, seconds: { type: "number" }, rpe: { type: "number" } },
          additionalProperties: false,
        },
      },
    },
    required: ["exercise", "sets"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const ref = read.str(input, "exercise", 60);
    if (!ref) throw new ToolInputError("Which exercise?");
    const ex = findExercise(ref);
    const key = ex?.key ?? `custom:${ref}`;
    const raw = Array.isArray(input.sets) ? (input.sets as Record<string, unknown>[]).slice(0, 12) : [];
    if (!raw.length) throw new ToolInputError("Give at least one set.");
    const s = await todaysSession(ctx.speaker);
    let order = s.items.findIndex((i) => i.key === key && !i.hidden);
    if (order < 0) {
      await gym.setItems(s.id, [...s.items, { key, block: "Extra", sets: raw.length, rest: exercise(key).rest }]);
      order = s.items.length;
    }
    const found = await gym.session(s.id);
    const done = (found?.sets ?? []).filter((x) => x.exOrder === order).map((x) => x.setNo);
    let next = done.length ? Math.max(...done) + 1 : 1;
    const prs: string[] = [];
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
    for (const r of raw) {
      const set = { exerciseKey: key, exOrder: order, setNo: next++, weight: num(r.weight), reps: num(r.reps), meters: num(r.meters), seconds: num(r.seconds), rpe: num(r.rpe) };
      if (set.weight === null && set.reps === null && set.meters === null && set.seconds === null) continue;
      const res = await gym.logSet(s, set);
      if (res.isPr) prs.push(`${set.weight ?? ""}${set.weight !== null ? "x" : ""}${set.reps ?? set.meters ?? set.seconds ?? ""}`);
    }
    const label = exercise(key).name;
    return {
      content: `Logged ${raw.length} set(s) of ${label} in "${s.title}".${prs.length ? ` PR: ${prs.join(", ")}!` : ""}`,
      summary: `Logged ${raw.length} set(s) of ${label}${prs.length ? " (PR)" : ""}`,
    };
  },
};

const finishWorkout: AgentTool = {
  name: "finish_workout",
  status: "Finishing the workout",
  pillar: "vitality",
  description: "Finish your open gym session today, with how it felt (1 to 5) and a note. Your partner gets a heads-up.",
  input_schema: { type: "object", properties: { feel: { type: "integer", minimum: 1, maximum: 5 }, notes: { type: "string" } }, additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const today = todayISO();
    const s = (await gym.sessions([ctx.speaker.id], today)).find((x) => x.onDate === today && x.status === "active");
    if (!s) return { content: "No open gym session today.", isError: true };
    const feel = read.num(input, "feel");
    await gym.finish(s.id, feel && feel >= 1 && feel <= 5 ? Math.round(feel) : null, read.str(input, "notes", 500));
    const partner = ctx.people.find((p) => p.role === "parent" && p.id !== ctx.speaker.id);
    if (partner) await notify([partner.id], { title: `${ctx.speaker.displayName} finished ${s.title}`, body: "Your turn.", url: "/gym" }).catch(() => {});
    return { content: `Finished ${s.title}.`, summary: `Finished workout: ${s.title}` };
  },
};

const liftHistory: AgentTool = {
  name: "get_lift_history",
  status: "Looking at lift history",
  pillar: "vitality",
  description: "Dad's or Mom's history: recent gym sessions, or for one exercise the best estimated 1-rep max, PRs and recent sets.",
  input_schema: { type: "object", properties: { ...personProp, exercise: { type: "string", description: "Leave out for recent sessions" } }, additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    if (p.role !== "parent") throw new ToolInputError("The gym is for Dad and Mom.");
    const ref = read.str(input, "exercise", 60);
    if (!ref) {
      const list = await gym.sessions([p.id], addDays(todayISO(), -28));
      if (!list.length) return { content: `${p.displayName} hasn't logged a session in the last 4 weeks.` };
      return { content: list.slice(0, 20).map((s) => `- ${s.onDate}: ${s.title} (${s.status}${s.feel ? `, felt ${s.feel}/5` : ""})`).join("\n") };
    }
    const ex = findExercise(ref);
    const key = ex?.key ?? `custom:${ref}`;
    const rows = await gym.history(p.id, key);
    if (!rows.length) return { content: `No ${exercise(key).name} logged for ${p.displayName} yet.` };
    const best = bestE1rm(rows);
    const prs = rows.filter((r) => r.isPr).slice(0, 5);
    const recent = rows.slice(0, 10);
    const fmtSet = (r: (typeof rows)[number]) => [r.weight !== null ? `${r.weight} lb` : "", r.reps !== null ? `x${r.reps}` : "", r.meters !== null ? `${r.meters} m` : "", r.seconds !== null ? `${r.seconds} s` : ""].filter(Boolean).join(" ");
    return {
      content: [
        `${p.displayName}, ${exercise(key).name}.${best ? ` Best estimated 1RM: ${Math.round(best)} lb.` : ""}`,
        prs.length ? `PRs: ${prs.map((r) => `${r.onDate} ${fmtSet(r)}`).join("; ")}` : "",
        `Recent: ${recent.map((r) => `${r.onDate} ${fmtSet(r)}`).join("; ")}`,
      ].filter(Boolean).join("\n"),
    };
  },
};

// ---------- Kids' training ----------
const logTrainingTool: AgentTool = {
  name: "log_training",
  status: "Logging training",
  pillar: "vitality",
  description:
    "Log a finished training session for a kid (default: their next session). Effort 1-10, body fresh/good/sore/pain (pain alerts parents), minutes, a note, and any test results (marks) by metric key from get_training. Reports new personal bests.",
  input_schema: {
    type: "object",
    properties: {
      ...personProp,
      session_key: { type: "string", description: "Leave out for the next session in the plan" },
      effort: { type: "integer", minimum: 1, maximum: 10 },
      body: { type: "string", enum: ["fresh", "good", "sore", "pain"] },
      minutes: { type: "integer", minimum: 1, maximum: 300 },
      note: { type: "string" },
      marks: { type: "object", description: 'Test results, e.g. {"fly30": "3.9"}', additionalProperties: { type: "string" } },
    },
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const p = person(ctx, input);
    const a = await athleteFor(p.id);
    if (!a) throw new ToolInputError(`${p.displayName} doesn't have a training plan yet.`);
    const key = read.str(input, "session_key", 80) ?? a.next?.key;
    if (!key) return { content: `${p.displayName}'s sessions are all done this week.` };
    const marks = typeof input.marks === "object" && input.marks ? Object.fromEntries(Object.entries(input.marks as Record<string, unknown>).map(([k, v]) => [k, String(v)])) : {};
    const res = await logTraining({
      personId: p.id,
      sessionKey: key,
      effort: read.num(input, "effort"),
      body: read.str(input, "body", 10),
      minutes: read.num(input, "minutes"),
      note: read.str(input, "note", 500),
      marks,
    });
    if (!res.ok) return { content: res.error, isError: true };
    const title = a.sessions.find((s) => s.key === key)?.title ?? key;
    return {
      content: `Logged ${title} for ${p.displayName}.${res.prs.length ? ` New best: ${res.prs.join(", ")}!` : ""}`,
      summary: `Logged training for ${p.displayName}: ${title}${res.prs.length ? " (new best)" : ""}`,
    };
  },
};

// ---------- Sunday check-in and the family pulse ----------
const getCheckins: AgentTool = {
  name: "get_checkins",
  status: "Reading check-ins",
  pillar: "legacy",
  description: "Sunday MVSCL check-ins: each person's pillar ratings (Strong / Steady / Needs love), their focus for the week and answers they shared. Parents see everyone's shared answers; others see their own.",
  input_schema: { type: "object", properties: { ...personProp, weeks: { type: "integer", minimum: 1, maximum: 12, description: "How far back. Default 2." } }, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const weeks = Math.min(12, Math.max(1, Math.round(read.num(input, "weeks") ?? 2)));
    const one = read.str(input, "person", 40) ? person(ctx, input) : null;
    const since = addDays(weekStartISO(), -7 * (weeks - 1));
    const list = (await mvscl.checkins(since)).filter((c) => (one ? c.personId === one.id : ctx.speaker.role === "parent" || c.personId === ctx.speaker.id));
    if (!list.length) return { content: "No check-ins in that window." };
    return {
      content: list
        .map((c) => {
          const rate = PILLARS.filter((p) => c.ratings[p]).map((p) => `${PILLAR_LABEL[p]} ${RATING_LABEL[c.ratings[p] as Rating]}`).join(", ");
          const notes = c.notes.filter((n) => !n.private || c.personId === ctx.speaker.id).map((n) => `  ${PILLAR_LABEL[n.pillar]}: "${n.question}" ${n.answer}`);
          return [`${name(ctx, c.personId)}, week of ${c.weekOf}: ${rate || "no ratings"}${c.focusPillar ? `. Focus: ${PILLAR_LABEL[c.focusPillar]}${c.focusText ? ` (${c.focusText})` : ""}` : ""}`, ...notes].join("\n");
        })
        .join("\n"),
    };
  },
};

const saveCheckinTool: AgentTool = {
  name: "save_checkin",
  status: "Saving your check-in",
  pillar: "legacy",
  description:
    "Save your own Sunday check-in for this week: rate each MVSCL pillar 3 Strong, 2 Steady or 1 Needs love, answer this week's question for a pillar if you like, and pick one pillar to focus on. Call get_checkin_questions first to get this week's questions.",
  input_schema: {
    type: "object",
    properties: {
      ratings: { type: "object", properties: Object.fromEntries(PILLARS.map((p) => [p, { type: "integer", minimum: 1, maximum: 3 }])), additionalProperties: false },
      answers: { type: "object", description: "Pillar -> answer to this week's question", properties: Object.fromEntries(PILLARS.map((p) => [p, { type: "string" }])), additionalProperties: false },
      private: { type: "boolean", description: "Leo and parents only: keep the answers to yourself." },
      focus_pillar: { type: "string", enum: [...PILLARS] },
      focus_text: { type: "string" },
    },
    required: ["ratings"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx, input) {
    const { saveCheckin } = await import("@/app/actions");
    const weekOf = weekStartISO();
    const r = (input.ratings ?? {}) as Record<string, unknown>;
    const ratings = Object.fromEntries(PILLARS.filter((p) => [1, 2, 3].includes(Number(r[p]))).map((p) => [p, Number(r[p]) as Rating]));
    const a = (input.answers ?? {}) as Record<string, unknown>;
    const priv = read.bool(input, "private") ?? false;
    const notes = PILLARS.filter((p) => typeof a[p] === "string" && (a[p] as string).trim()).map((p) => ({ pillar: p, question: questionFor(p, ctx.speaker.role, weekOf), answer: String(a[p]).slice(0, 2000), private: priv }));
    const fp = read.str(input, "focus_pillar", 12) as Pillar | null;
    await saveCheckin({ ratings, notes, focusPillar: fp && PILLARS.includes(fp) ? fp : null, focusText: read.str(input, "focus_text", 200) });
    return { content: `Saved your check-in for the week of ${weekOf}.`, summary: "Saved Sunday check-in" };
  },
};

const checkinQuestions: AgentTool = {
  name: "get_checkin_questions",
  status: "Getting this week's questions",
  pillar: "legacy",
  description: "This week's Sunday check-in question for each MVSCL pillar (they rotate weekly), and who has checked in so far.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct" },
  async run(ctx) {
    const weekOf = weekStartISO();
    const done = await mvscl.checkedIn(weekOf);
    const who = ctx.people.filter((p) => p.role !== "kitchen");
    return {
      content: [
        `Week of ${weekOf}. Rate each pillar 3 Strong, 2 Steady, 1 Needs love.`,
        ...PILLARS.map((p) => `- ${PILLAR_LABEL[p]}: ${questionFor(p, ctx.speaker.role, weekOf)}`),
        `Checked in: ${who.filter((p) => done.has(p.id)).map((p) => p.displayName).join(", ") || "nobody yet"}.`,
      ].join("\n"),
    };
  },
};

const pulse: AgentTool = {
  name: "family_pulse",
  status: "Checking the family pulse",
  pillar: "legacy",
  description: "Parents only: each person's daily mood taps for the last 7 days, weekly mood averages for 6 weeks, and a flag when someone's mood has dipped two weeks running.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx) {
    const points = await mvscl.moodHistory(45);
    const rows = ctx.people
      .filter((p) => p.role !== "kitchen")
      .map((p) => {
        const t = moodTrend(points, p.id);
        const weeks = t.weeks.map((w) => (w.avg === null ? "-" : w.avg.toFixed(1))).join(" ");
        return `- ${p.displayName}${t.dip ? " (DIP: worth a check-in)" : ""}: last 7 days ${t.last7.map((m) => m ?? "-").join(", ")}; weekly avg (1 rough to 5 great) ${weeks}`;
      });
    return { content: rows.join("\n") };
  },
};

export const moreTools: AgentTool[] = [
  getPrizes, askPrize, answerPrizeAsk, addPrize, removePrize, givePoints,
  getHomework, addHw, doneHw, removeHw, noHw, checkHw,
  logSet, finishWorkout, liftHistory,
  logTrainingTool,
  checkinQuestions, getCheckins, saveCheckinTool, pulse,
];
