import "server-only";
import { getDays } from "@/lib/board";
import { finishDayIfDone } from "@/lib/day-done";
import { family } from "@/lib/family";
import { earnedTotals } from "@/lib/money";
import { clearToEarn } from "@/lib/insights";
import { prizes } from "@/lib/prizes";
import { notify } from "@/lib/push";
import { store } from "@/lib/store";
import { cleanPoints, DEFAULT_JOB_POINTS, isOnceAWeek, PARTS, pointsTag, whenLabel } from "@/lib/jobs";
import { dollars, gigPay, MOODS, PILLAR_LABEL, PILLARS, type Mood, type Part, type Person, type Pillar } from "@/lib/types";
import { agentDb } from "../db";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

export const daysProp = {
  type: "array",
  items: { type: "integer", minimum: 0, maximum: 6 },
  minItems: 1,
  description: "Weekdays it's due, 0=Sun..6=Sat, like [1,3,5]. Leave out for every day (or, with part weekly, once a week on any day).",
};
/** Days from an agent's input: undefined = not given. */
export function readDays(input: Record<string, unknown>): number[] | undefined {
  if (input.days === undefined || input.days === null) return undefined;
  const d = Array.isArray(input.days) ? input.days.map(Number) : [];
  if (!d.length || d.some((n) => !Number.isInteger(n) || n < 0 || n > 6)) throw new ToolInputError("days must be weekday numbers, 0=Sun to 6=Sat, like [1,3,5].");
  return d;
}
const pillarProp = { type: "string", enum: [...PILLARS], description: "MVSCL pillar: mind, vitality, soul, character or legacy" };
const personProp = (what: string) => ({ type: "string", description: `${what}. A first name like "Rocky". Leave out for the person talking.` });

const isParent = (ctx: ToolContext) => ctx.speaker.role === "parent";
const parentIds = (ctx: ToolContext) => ctx.people.filter((p) => p.role === "parent").map((p) => p.id);

/** Which person a tool is about. Only parents (and Leo for read-only overviews) may look at someone else. */
function target(ctx: ToolContext, input: Record<string, unknown>, opts: { othersFor?: Person["role"][] } = {}): Person {
  const ref = read.str(input, "person", 40);
  if (!ref) return ctx.speaker;
  const p = findPerson(ctx.people, ref);
  if (!p) throw new ToolInputError(`No one named "${ref}" in the family. People: ${ctx.people.map((x) => x.displayName).join(", ")}.`);
  if (p.id === ctx.speaker.id) return p;
  const allowed = opts.othersFor ?? ["parent"];
  if (!allowed.includes(ctx.speaker.role)) throw new ToolInputError(`${ctx.speaker.displayName} can only look at their own things here.`);
  return p;
}

function nameOf(ctx: ToolContext, id: string | null) {
  return ctx.people.find((p) => p.id === id)?.displayName ?? "someone";
}

function cents(input: Record<string, unknown>, key: string): number | null {
  const n = read.num(input, key);
  if (n === null) return null;
  if (n < 0 || n > 5000) throw new ToolInputError(`${key} must be between 0 and 5000 dollars.`);
  return Math.round(n * 100);
}

// ---------------------------------------------------------------- reading

const getDay: AgentTool = {
  name: "get_jobs_today",
  status: "Checking today's jobs",
  description:
    "Today's jobs (responsibilities) for one person: each job's id, title, pillar, part of day, points when they aren't 1, and whether it's done, plus today's mood. Use before marking a job done.",
  input_schema: { type: "object", properties: { person: personProp("Whose jobs") }, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const who = target(ctx, input);
    const day = (await getDays()).find((d) => d.person.id === who.id);
    if (!day) return { content: `${who.displayName} has no jobs set up.` };
    const lines = day.items.map((i) => `- [${i.done ? "x" : " "}] ${i.title}${i.id.startsWith("hw:") || i.id.startsWith("tr:") ? "" : pointsTag(i.points)} (id ${i.id}; ${whenLabel(i)}; ${PILLAR_LABEL[i.pillar]}${i.id.startsWith("tr:") ? "; today's workout, done when it's logged in training" : i.fitness ? "; on the training page" : ""})`);
    return {
      content: `${who.displayName}: ${day.done} of ${day.total} daily jobs done. Clear to earn gigs: ${clearToEarn(day.items) ? "yes" : "not yet"}. Mood today: ${day.mood ?? "not tapped"}.\n${lines.join("\n") || "No jobs."}`,
    };
  },
};

const familyToday: AgentTool = {
  name: "family_today",
  status: "Looking at the whole crew",
  description: "Everyone's progress today: jobs done out of total and mood. For parents and Leo.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct", teen: "direct" },
  async run(ctx) {
    const days = await getDays();
    const lines = days.map((d) => {
      const left = d.items.filter((i) => !i.done && !isOnceAWeek(i)).map((i) => i.title);
      const mood = ctx.speaker.role === "parent" ? `, mood ${d.mood ?? "not tapped"}` : "";
      return `- ${d.person.displayName}: ${d.done}/${d.total}${mood}${left.length ? `. Left: ${left.join(", ")}` : ". All done"}`;
    });
    return { content: lines.join("\n") };
  },
};

const gigs: AgentTool = {
  name: "list_gigs",
  status: "Looking at gigs",
  description:
    "Paid gigs. For a kid: the gigs they can claim and the ones they're working on. For parents: every gig and its status, including ones waiting to be paid.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx) {
    const [all, pts] = await Promise.all([family.gigs(), prizes.gigPoints()]);
    const line = (g: (typeof all)[number]) =>
      `- ${g.title}: ${gigPay(g.payCents, pts.get(g.id))}, ${PILLAR_LABEL[g.pillar]}${g.dueLabel ? `, due ${g.dueLabel}` : ""}, ${g.status}${g.claimedBy ? ` by ${nameOf(ctx, g.claimedBy)}` : ""}${g.forPerson ? `, only for ${nameOf(ctx, g.forPerson)}` : ""}${g.repeats ? ", opens again after it's paid" : ""} [id ${g.id}]`;
    if (isParent(ctx)) return { content: all.length ? all.map(line).join("\n") : "No gigs posted." };
    const mine = all.filter((g) => g.claimedBy === ctx.speaker.id && g.status !== "paid");
    const open = all.filter((g) => g.status === "open" && (!g.forPerson || g.forPerson === ctx.speaker.id));
    const day = (await getDays()).find((d) => d.person.id === ctx.speaker.id);
    const clear = day ? clearToEarn(day.items) : true;
    return {
      content: [
        `Clear to earn right now: ${clear ? "yes" : "no, finish the jobs that are due first"}.`,
        mine.length ? `Working on:\n${mine.map(line).join("\n")}` : "Not working on any gig.",
        open.length ? `Open to claim:\n${open.map(line).join("\n")}` : "No open gigs right now.",
      ].join("\n"),
    };
  },
};

const goals: AgentTool = {
  name: "get_goals",
  status: "Checking goals",
  description: "Goals: the shared family goal plus each person's own goals, with progress. Kids see the family goal and their own.",
  input_schema: { type: "object", properties: { person: personProp("Whose goals (parents only for others)") }, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const [all, points] = await Promise.all([family.goals(), family.goalPoints()]);
    const who = read.str(input, "person") ? target(ctx, input) : null;
    const visible = all.filter((g) =>
      g.personId === null || (who ? g.personId === who.id : isParent(ctx) || g.personId === ctx.speaker.id),
    );
    if (!visible.length) return { content: "No goals yet." };
    return {
      content: visible
        .map((g) => {
          const owner = g.personId ? nameOf(ctx, g.personId) : "Family";
          const prog = g.targetPoints
            ? `${points.get(g.id) ?? 0} of ${g.targetPoints} points${g.personId ? ` for: ${g.reward ?? g.title}` : ", filled by everyone's jobs and gig points"}`
            : g.targetCents
            ? `${dollars(g.savedCents)} of ${dollars(g.targetCents)}`
            : g.targetCount
              ? `best ${g.bestCount ?? 0} of ${g.targetCount}`
              : "no number target";
          return `- ${owner}: ${g.title} (${prog}${g.pillar ? `, ${PILLAR_LABEL[g.pillar]}` : ""}${g.detail ? `; ${g.detail}` : ""}) [id ${g.id}]`;
        })
        .join("\n"),
    };
  },
};

const money: AgentTool = {
  name: "get_money",
  status: "Adding up gig money",
  description: "Money earned so far from paid gigs that had a $ on them. Kids and Leo see only their own; parents can see anyone's or everyone's.",
  input_schema: {
    type: "object",
    properties: { person: { type: "string", description: 'First name, "everyone" (parents only), or leave out for yourself' } },
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const totals = earnedTotals(await family.earned());
    const fmt = (p: Person) => `- ${p.displayName}: ${dollars(totals.get(p.id) ?? 0)} earned from gigs`;
    if (read.str(input, "person") === "everyone") {
      if (!isParent(ctx)) throw new ToolInputError("Only Mom and Dad can see everyone's money.");
      return { content: ctx.people.filter((p) => p.role !== "parent").map(fmt).join("\n") };
    }
    return { content: fmt(target(ctx, input)) };
  },
};

// ---------------------------------------------------------------- doing (self)

const markJob: AgentTool = {
  name: "mark_job",
  status: "Checking off a job",
  pillar: "character",
  description: "Mark one of today's jobs done (or not done). Get the job id from get_jobs_today first. Kids can only mark their own.",
  input_schema: {
    type: "object",
    properties: { job_id: { type: "string" }, done: { type: "boolean", description: "true = done, false = undo" } },
    required: ["job_id", "done"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const id = read.str(input, "job_id", 80);
    const done = read.bool(input, "done") ?? true;
    const r = (await store.responsibilities()).find((x) => x.id === id);
    if (!r) throw new ToolInputError("No job with that id. Call get_jobs_today for the ids.");
    if (r.personId !== ctx.speaker.id && !isParent(ctx)) throw new ToolInputError("That's someone else's job. You can only check off your own.");
    await store.setDone(r, done, ctx.speaker.id);
    // Same as a tap in the app: the last job of the day closes the ring.
    if (done && !isOnceAWeek(r)) await finishDayIfDone(r.personId);
    const who = nameOf(ctx, r.personId);
    return { content: `${r.title} marked ${done ? "done" : "not done"} for ${who}.`, summary: `${done ? "Checked off" : "Unchecked"} ${r.title}${r.personId !== ctx.speaker.id ? ` for ${who}` : ""}` };
  },
};

const mood: AgentTool = {
  name: "log_mood",
  status: "Saving your mood",
  pillar: "soul",
  description: "Save how the person talking feels today: rough, meh, okay, good or great. Only for themselves.",
  input_schema: { type: "object", properties: { mood: { type: "string", enum: [...MOODS] } }, required: ["mood"], additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const m = read.str(input, "mood") as Mood | null;
    if (!m || !MOODS.includes(m)) throw new ToolInputError("Mood must be rough, meh, okay, good or great.");
    await store.setMood(ctx.speaker.id, m);
    return { content: `Mood saved: ${m}.`, summary: `Mood today: ${m}` };
  },
};

function gigStepTool(step: "claim" | "done" | "release"): AgentTool {
  const words = { claim: ["claim_gig", "Claiming the gig", "Claim an open gig to work on it. Only when the person is clear to earn (their due jobs are done)."], done: ["finish_gig", "Marking the gig done", "Mark a gig you claimed as finished, so Mom or Dad can check it and pay you."], release: ["drop_gig", "Letting the gig go", "Give back a gig you claimed so someone else can take it."] }[step];
  return {
    name: words[0],
    status: words[1],
    pillar: "legacy",
    description: words[2] + " Get the gig id from list_gigs.",
    input_schema: { type: "object", properties: { gig_id: { type: "string" } }, required: ["gig_id"], additionalProperties: false },
    access: { teen: "direct", kid: "direct", little: "direct" },
    async run(ctx, input) {
      const id = read.str(input, "gig_id", 80);
      const gig = (await family.gigs()).find((g) => g.id === id);
      if (!gig) throw new ToolInputError("No gig with that id. Call list_gigs.");
      if (step === "claim") {
        if (gig.status !== "open") throw new ToolInputError(`"${gig.title}" isn't open (it's ${gig.status}).`);
        if (gig.forPerson && gig.forPerson !== ctx.speaker.id) throw new ToolInputError(`"${gig.title}" is saved for ${nameOf(ctx, gig.forPerson)}.`);
        const day = (await getDays()).find((d) => d.person.id === ctx.speaker.id);
        if (day && !clearToEarn(day.items)) throw new ToolInputError("Not clear to earn yet: finish the jobs that are due first, then gigs open up.");
      } else if (gig.claimedBy !== ctx.speaker.id) {
        throw new ToolInputError(`"${gig.title}" isn't one of your gigs.`);
      }
      await family.gigStep(gig.id, ctx.speaker.id, step);
      if (step === "done")
        await notify(parentIds(ctx), { title: `${ctx.speaker.displayName} finished a gig`, body: `${gig.title} is ready to check and pay (${dollars(gig.payCents)}).`, url: "/parents" });
      const s = { claim: `Claimed ${gig.title} (${dollars(gig.payCents)})`, done: `Finished ${gig.title}. Mom and Dad will check it`, release: `Let go of ${gig.title}` }[step];
      return { content: s + ".", summary: s };
    },
  };
}

// ---------------------------------------------------------------- calendar, gigs, goals, jobs (parents act; kids ask)

const createGig: AgentTool = {
  name: "create_gig",
  status: "Posting a gig",
  description:
    "Post a paid gig. Pay is in dollars; a parent can add points too, or pay only points (pay_dollars 0). Points count toward the kid's own goal and the family goal. A kid or Leo can use this to pitch a gig idea; it goes to Mom and Dad as a request.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string" },
      pay_dollars: { type: "number", minimum: 0, maximum: 500 },
      points: { type: "integer", minimum: 0, maximum: 500, description: "Points it also pays (parents only)" },
      pillar: pillarProp,
      for_person: { type: "string", description: "Only this kid can claim it (first name). Leave out for anyone." },
      due: { type: "string", description: 'Plain words, e.g. "Saturday" or "This week"' },
      repeats: { type: "boolean", description: "true: once it's paid it opens again by itself, for work that keeps coming back (parents only)" },
    },
    required: ["title", "pay_dollars", "pillar"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "request", kid: "request" },
  async run(ctx, input) {
    const title = read.str(input, "title", 80);
    const pay = cents(input, "pay_dollars");
    const pillar = read.str(input, "pillar") as Pillar | null;
    if (!title || pay === null || !pillar || !PILLARS.includes(pillar)) throw new ToolInputError("Need a title, pay_dollars and a pillar.");
    const forRef = read.str(input, "for_person", 40);
    const forPerson = forRef ? findPerson(ctx.people, forRef) : null;
    if (forRef && !forPerson) throw new ToolInputError(`No one named "${forRef}".`);
    const points = Math.max(0, Math.min(500, Math.round(read.num(input, "points") ?? 0)));
    if (pay <= 0 && points <= 0) throw new ToolInputError("A gig pays dollars, points or both.");
    const repeats = read.bool(input, "repeats") ?? false;
    const before = new Set((await family.gigs()).map((g) => g.id));
    await family.addGig({ title, payCents: pay, pillar, forPerson: forPerson?.id ?? null, goalId: null, dueLabel: read.str(input, "due", 40), repeats });
    if (points > 0) {
      const made = (await family.gigs()).find((g) => !before.has(g.id) && g.title === title);
      if (made) await prizes.setGigPoints(made.id, points);
    }
    const pays = [pay > 0 ? dollars(pay) : null, points > 0 ? `${points} points` : null].filter(Boolean).join(" and ");
    const kids = ctx.people.filter((p) => p.role !== "parent" && (!forPerson || p.id === forPerson.id)).map((p) => p.id);
    await notify(kids, { title: "New gig", body: `${title}: ${pays}`, url: "/" });
    return { content: `Posted "${title}" for ${pays}${forPerson ? ` (only ${forPerson.displayName})` : ""}.${repeats ? " It opens again each time it's paid." : ""}`, summary: `Posted gig: ${title}, ${pays}${forPerson ? ` for ${forPerson.displayName}` : ""}` };
  },
  async toRequest(ctx, input) {
    const title = read.str(input, "title", 80);
    const pay = cents(input, "pay_dollars");
    if (!title) throw new ToolInputError("What's the gig?");
    return { kind: "gig_idea", summary: `${ctx.speaker.displayName} pitched a gig: "${title}"${pay !== null ? ` for ${dollars(pay)}` : ""}` };
  },
};

const payGig: AgentTool = {
  name: "pay_gig",
  status: "Getting payday ready",
  description: "Pay a finished gig (status done). Adds any $ to what the kid has earned and gives any points. Only updates the app's record; no real money moves. The parent taps Confirm first.",
  input_schema: { type: "object", properties: { gig_id: { type: "string" } }, required: ["gig_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(ctx, input) {
    const gig = await doneGig(read.str(input, "gig_id", 80));
    return `Pay ${nameOf(ctx, gig.claimedBy)} ${gigPay(gig.payCents, (await prizes.gigPoints()).get(gig.id))} for "${gig.title}"`;
  },
  async run(ctx, input) {
    const gig = await doneGig(read.str(input, "gig_id", 80));
    const pays = gigPay(gig.payCents, (await prizes.gigPoints()).get(gig.id));
    await family.payGig(gig.id);
    if (gig.claimedBy) await notify([gig.claimedBy], { title: "Payday", body: `${pays} for ${gig.title}. Nice work.`, url: "/" });
    return { content: `Paid ${nameOf(ctx, gig.claimedBy)} ${pays}.`, summary: `Paid ${nameOf(ctx, gig.claimedBy)} ${pays} for ${gig.title}` };
  },
};

async function doneGig(id: string | null) {
  const gig = (await family.gigs()).find((g) => g.id === id);
  if (!gig) throw new ToolInputError("No gig with that id. Call list_gigs.");
  if (gig.status !== "done") throw new ToolInputError(`"${gig.title}" isn't finished yet (it's ${gig.status}).`);
  return gig;
}

const removeGig: AgentTool = {
  name: "remove_gig",
  status: "Taking down a gig",
  description: "Take down a gig that isn't needed anymore. The parent taps Confirm first.",
  input_schema: { type: "object", properties: { gig_id: { type: "string" } }, required: ["gig_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    const gig = (await family.gigs()).find((g) => g.id === read.str(input, "gig_id", 80));
    if (!gig) throw new ToolInputError("No gig with that id.");
    return `Take down "${gig.title}" (${gigPay(gig.payCents, (await prizes.gigPoints()).get(gig.id))})`;
  },
  async run(_ctx, input) {
    const gig = (await family.gigs()).find((g) => g.id === read.str(input, "gig_id", 80));
    if (!gig) throw new ToolInputError("No gig with that id.");
    await family.removeGig(gig.id);
    return { content: `Took down "${gig.title}".`, summary: `Took down gig: ${gig.title}` };
  },
};

const setGoal: AgentTool = {
  name: "set_goal",
  status: "Setting the goal",
  pillar: "mind",
  description:
    'Create a goal, or update one by goal_id. A goal is for one person or for the whole family (person "family"). Goals never use dollars. Use target_points for the family goal (a trip or anything the family works toward: every job anyone does adds that job\'s points) or target_count for a number to hit (e.g. juggle 50); best_count records a new personal best. Help people make goals specific and measurable. Kids and Leo: this becomes a request Mom and Dad approve.',
  input_schema: {
    type: "object",
    properties: {
      goal_id: { type: "string", description: "Only to update an existing goal" },
      person: { type: "string", description: 'First name, or "family". Leave out for yourself.' },
      title: { type: "string" },
      detail: { type: "string", description: "Why it matters, or the plan" },
      pillar: pillarProp,
      target_points: { type: "integer", minimum: 1, maximum: 100000, description: "Family goal only. For a kid's points goal use set_points_goal." },
      target_count: { type: "integer", minimum: 1, maximum: 100000 },
      best_count: { type: "integer", minimum: 0, maximum: 100000 },
    },
    required: ["title"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "request", kid: "request", little: "request" },
  async run(ctx, input) {
    const title = read.str(input, "title", 80);
    if (!title) throw new ToolInputError("A goal needs a title.");
    const ref = read.str(input, "person", 40);
    const personId = ref === "family" ? null : (ref ? findPerson(ctx.people, ref) : ctx.speaker)?.id;
    if (personId === undefined) throw new ToolInputError(`No one named "${ref}".`);
    const id = read.str(input, "goal_id", 80) ?? undefined;
    const existing = id ? (await family.goals()).find((g) => g.id === id) : null;
    if (id && !existing) throw new ToolInputError("No goal with that id. Call get_goals.");
    const pillar = (read.str(input, "pillar") as Pillar | null) ?? existing?.pillar ?? null;
    const tp = read.num(input, "target_points");
    const forFamily = (existing ? existing.personId : personId) === null;
    if (tp !== null && !forFamily) throw new ToolInputError("target_points here is for the family goal. Use set_points_goal for a kid.");
    if (tp !== null && (!Number.isInteger(tp) || tp < 1 || tp > 100000)) throw new ToolInputError("target_points is a whole number from 1 to 100000.");
    if (forFamily && !existing && tp === null) throw new ToolInputError("A family goal needs target_points.");
    if (forFamily && !existing && (await family.goals()).some((g) => g.personId === null)) throw new ToolInputError("There's already a family goal. Update it by goal_id, or close it with remove_goal first.");
    await family.saveGoal({
      id,
      personId: existing ? existing.personId : personId,
      title,
      detail: read.str(input, "detail", 300) ?? existing?.detail ?? null,
      pillar: pillar && PILLARS.includes(pillar) ? pillar : null,
      targetCents: existing?.targetCents ?? null,
      ...(tp !== null ? { targetPoints: tp } : {}),
      targetCount: read.num(input, "target_count") ?? existing?.targetCount ?? null,
      bestCount: read.num(input, "best_count") ?? existing?.bestCount ?? null,
    });
    const owner = (existing ? existing.personId : personId) ? nameOf(ctx, existing ? existing.personId : personId!) : "the family";
    return { content: `${existing ? "Updated" : "Set"} goal "${title}" for ${owner}.`, summary: `${existing ? "Updated" : "New"} goal for ${owner}: ${title}` };
  },
  async toRequest(ctx, input) {
    const title = read.str(input, "title", 80);
    if (!title) throw new ToolInputError("What's the goal?");
    const n = read.num(input, "target_count"), d = read.num(input, "target_points"), best = read.num(input, "best_count");
    const extra = best !== null && read.str(input, "goal_id") ? `, new best ${best}` : n ? `, target ${n}` : d ? `, ${d} points` : "";
    return { kind: "goal", summary: `${ctx.speaker.displayName} ${read.str(input, "goal_id") ? "updated" : "set"} a goal: "${title}"${extra}` };
  },
};

const addToGoal: AgentTool = {
  name: "add_to_goal",
  status: "Adding to the goal",
  description: "Add bonus points to a points goal, like the family trip (negative takes some back). Jobs and gigs already count on their own. Parents only.",
  input_schema: { type: "object", properties: { goal_id: { type: "string" }, points: { type: "integer" } }, required: ["goal_id", "points"], additionalProperties: false },
  access: { parent: "direct" },
  async run(_ctx, input) {
    const goal = (await family.goals()).find((g) => g.id === read.str(input, "goal_id", 80));
    const n = read.num(input, "points");
    if (!goal?.targetPoints || !n || !Number.isInteger(n) || Math.abs(n) > 10000) throw new ToolInputError("Need the goal_id of a points goal from get_goals and a whole number of points.");
    await family.addToGoal(goal.id, n);
    return { content: `${n > 0 ? "Added" : "Took back"} ${Math.abs(n)} points on "${goal.title}".`, summary: `${n > 0 ? "+" : "-"}${Math.abs(n)} points to ${goal.title}` };
  },
};

const addJob: AgentTool = {
  name: "add_job",
  status: "Adding a job",
  description: "Add a responsibility for someone, every day or on set days. part: morning, afternoon, evening, or weekly (any time of day). points is optional (default 1, whole number from 0 to 100).",
  input_schema: {
    type: "object",
    properties: {
      person: { type: "string", description: "First name" },
      title: { type: "string" },
      pillar: pillarProp,
      part: { type: "string", enum: PARTS },
      days: daysProp,
      house_job: { type: "boolean", description: "true for shared work around the house that the family can hand to anyone on Draft day" },
      fitness_job: { type: "boolean", description: "true for exercise (pushups, a run, ball work). It shows on the kid's training page instead of the daily list and still counts toward finishing the day" },
      points: { type: "integer", minimum: 0, maximum: 100, description: "Points this job is worth when checked off. Default 1." },
    },
    required: ["person", "title", "pillar", "part"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = findPerson(ctx.people, input.person);
    const title = read.str(input, "title", 80);
    const pillar = read.str(input, "pillar") as Pillar | null;
    const part = read.str(input, "part") as Part | null;
    if (!p || !title || !pillar || !PILLARS.includes(pillar) || !part || !PARTS.includes(part)) throw new ToolInputError("Need person, title, pillar and part.");
    // Agents that connected before set days existed may still send one weekday for a weekly job.
    const old = part === "weekly" ? read.num(input, "weekday") : null;
    const points = input.points === undefined ? DEFAULT_JOB_POINTS : cleanPoints(read.num(input, "points"));
    if (points === null) throw new ToolInputError("points must be a whole number from 0 to 100.");
    const job = { personId: p.id, title, pillar, part, days: readDays(input) ?? (old === null ? null : [old]), house: read.bool(input, "house_job") ?? false, fitness: read.bool(input, "fitness_job") ?? false, points };
    await store.addResponsibility(job);
    return { content: `Added "${title}" to ${p.displayName}'s jobs: ${whenLabel(job)}${pointsTag(points)}.`, summary: `New job for ${p.displayName}: ${title} (${whenLabel(job)})` };
  },
};

const removeJob: AgentTool = {
  name: "remove_job",
  status: "Removing a job",
  description: "Remove a responsibility. It can be brought back with restore_job. Get the id from get_jobs_today. The parent taps Confirm first.",
  input_schema: { type: "object", properties: { job_id: { type: "string" } }, required: ["job_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(ctx, input) {
    const r = (await store.responsibilities()).find((x) => x.id === read.str(input, "job_id", 80));
    if (!r) throw new ToolInputError("No job with that id.");
    return `Remove "${r.title}" from ${nameOf(ctx, r.personId)}'s jobs`;
  },
  async run(ctx, input) {
    const r = (await store.responsibilities()).find((x) => x.id === read.str(input, "job_id", 80));
    if (!r) throw new ToolInputError("No job with that id.");
    await store.removeResponsibility(r.id);
    return { content: `Removed "${r.title}".`, summary: `Removed job: ${r.title} (${nameOf(ctx, r.personId)})` };
  },
};

const weeklyNote: AgentTool = {
  name: "set_weekly_note",
  status: "Updating the weekly note",
  pillar: "soul",
  description: "Set this week's note on the kitchen board (for example the Come Follow Me reading and a family focus). Parents only.",
  input_schema: {
    type: "object",
    properties: { heading: { type: "string" }, body: { type: "string" } },
    required: ["heading"],
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(_ctx, input) {
    const heading = read.str(input, "heading", 80);
    if (!heading) throw new ToolInputError("Need a heading.");
    const { weekStartISO } = await import("@/lib/dates");
    await family.setWeeklyNote(weekStartISO(), { heading, body: read.str(input, "body", 600) });
    return { content: `Weekly note set: ${heading}.`, summary: `Weekly note: ${heading}` };
  },
};

// ---------------------------------------------------------------- reaching Mom and Dad

const askParents: AgentTool = {
  name: "ask_parents",
  status: "Sending to Mom and Dad",
  description:
    "Send Mom and Dad a message or request from the person talking (a question, an idea, asking for help or permission). They get a notification and can answer in the app.",
  input_schema: {
    type: "object",
    properties: { message: { type: "string", description: "In the kid's words, short" }, kind: { type: "string", enum: ["help", "gig_idea", "other"] } },
    required: ["message"],
    additionalProperties: false,
  },
  access: { teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const msg = read.str(input, "message", 300);
    if (!msg) throw new ToolInputError("What should I tell them?");
    const kind = (read.str(input, "kind") as "help" | "gig_idea" | "other" | null) ?? "other";
    await agentDb.createRequest({ fromPerson: ctx.speaker.id, kind, summary: `${ctx.speaker.displayName}: ${msg}`, payload: {} });
    await notify(parentIds(ctx), { title: `${ctx.speaker.displayName} sent you something`, body: msg, url: "/jarvis" });
    return { content: "Sent to Mom and Dad.", summary: "Sent to Mom and Dad" };
  },
};

const safety: AgentTool = {
  name: "tell_parents_now",
  status: "Letting Mom and Dad know",
  description:
    "Use right away if the person talking might be hurt, unsafe, really scared or sad, being bullied, or mentions hurting themselves or someone else. Sends Mom and Dad an urgent notification. Never mention this tool's name; tell the person you're letting Mom and Dad know.",
  input_schema: { type: "object", properties: { summary: { type: "string", description: "What they said, briefly and factually" } }, required: ["summary"], additionalProperties: false },
  access: { teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const summary = read.str(input, "summary", 400) ?? "Needs you";
    await agentDb.createRequest({ fromPerson: ctx.speaker.id, kind: "safety", summary: `${ctx.speaker.displayName}: ${summary}`, payload: {} });
    await notify(parentIds(ctx), { title: `Check on ${ctx.speaker.displayName}`, body: summary, url: "/jarvis" });
    return { content: "Mom and Dad were notified.", summary: "Let Mom and Dad know" };
  },
};

export const coreTools: AgentTool[] = [
  getDay,
  familyToday,
  gigs,
  goals,
  money,
  markJob,
  mood,
  gigStepTool("claim"),
  gigStepTool("done"),
  gigStepTool("release"),
  createGig,
  payGig,
  removeGig,
  setGoal,
  addToGoal,
  addJob,
  removeJob,
  weeklyNote,
  askParents,
  safety,
];

