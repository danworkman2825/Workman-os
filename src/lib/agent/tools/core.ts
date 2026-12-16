import "server-only";
import { getDays } from "@/lib/board";
import { todayISO } from "@/lib/dates";
import { family } from "@/lib/family";
import { clearToEarn } from "@/lib/insights";
import { notify } from "@/lib/push";
import { store } from "@/lib/store";
import { dollars, MOODS, PART_LABEL, PILLAR_LABEL, PILLARS, type Mood, type Part, type Person, type Pillar } from "@/lib/types";
import { agentDb } from "../db";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";
import { addDays, denverDayStart, denverToISO, fmtWhen } from "../time";

const PARTS: Part[] = ["morning", "afternoon", "evening", "weekly"];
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

function parseDay(input: Record<string, unknown>, key = "date"): string {
  const v = read.str(input, key, 20) ?? "today";
  if (v === "today") return todayISO();
  if (v === "tomorrow") return addDays(todayISO(), 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ToolInputError(`Use a date like 2026-12-18 for ${key}.`);
  return v;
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
    "Today's jobs (responsibilities) for one person: each job's id, title, pillar, part of day and whether it's done, plus today's mood. Use before marking a job done.",
  input_schema: { type: "object", properties: { person: personProp("Whose jobs") }, additionalProperties: false },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const who = target(ctx, input);
    const day = (await getDays()).find((d) => d.person.id === who.id);
    if (!day) return { content: `${who.displayName} has no jobs set up.` };
    const lines = day.items.map((i) => `- [${i.done ? "x" : " "}] ${i.title} (id ${i.id}; ${PART_LABEL[i.part]}; ${PILLAR_LABEL[i.pillar]})`);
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
      const left = d.items.filter((i) => !i.done && i.part !== "weekly").map((i) => i.title);
      const mood = ctx.speaker.role === "parent" ? `, mood ${d.mood ?? "not tapped"}` : "";
      return `- ${d.person.displayName}: ${d.done}/${d.total}${mood}${left.length ? `. Left: ${left.join(", ")}` : ". All done"}`;
    });
    return { content: lines.join("\n") };
  },
};

const calendar: AgentTool = {
  name: "get_calendar",
  status: "Checking the calendar",
  description: "Family calendar events from a start date for a number of days. Each event has an id, title, detail and time (Mountain).",
  input_schema: {
    type: "object",
    properties: {
      date: { type: "string", description: 'Start date: "today", "tomorrow" or YYYY-MM-DD' },
      days: { type: "integer", minimum: 1, maximum: 31, description: "How many days to show. Default 1." },
    },
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(_ctx, input) {
    const start = parseDay(input);
    const days = Math.min(31, Math.max(1, read.num(input, "days") ?? 1));
    const events = await family.events(denverDayStart(start), denverDayStart(addDays(start, days)));
    if (!events.length) return { content: `Nothing on the calendar from ${start} for ${days} day(s).` };
    return { content: events.map((e) => `- ${fmtWhen(e.startsAt)}: ${e.title}${e.detail ? ` (${e.detail})` : ""} [id ${e.id}]`).join("\n") };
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
    const [all, goals] = await Promise.all([family.gigs(), family.goals()]);
    const goalName = (id: string | null) => goals.find((g) => g.id === id)?.title;
    const line = (g: (typeof all)[number]) =>
      `- ${g.title}: ${dollars(g.payCents)}${g.goalId ? ` (goes to "${goalName(g.goalId)}")` : ""}, ${PILLAR_LABEL[g.pillar]}${g.dueLabel ? `, due ${g.dueLabel}` : ""}, ${g.status}${g.claimedBy ? ` by ${nameOf(ctx, g.claimedBy)}` : ""}${g.forPerson ? `, only for ${nameOf(ctx, g.forPerson)}` : ""} [id ${g.id}]`;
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
    const all = await family.goals();
    const who = read.str(input, "person") ? target(ctx, input) : null;
    const visible = all.filter((g) =>
      g.personId === null || (who ? g.personId === who.id : isParent(ctx) || g.personId === ctx.speaker.id),
    );
    if (!visible.length) return { content: "No goals yet." };
    return {
      content: visible
        .map((g) => {
          const owner = g.personId ? nameOf(ctx, g.personId) : "Family";
          const prog = g.targetCents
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
  status: "Checking Spend, Save and Tithing",
  description: "Money balances in the Spend, Save and Tithing buckets. Kids and Leo see only their own; parents can see anyone's or everyone's.",
  input_schema: {
    type: "object",
    properties: { person: { type: "string", description: 'First name, "everyone" (parents only), or leave out for yourself' } },
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "direct", kid: "direct", little: "direct" },
  async run(ctx, input) {
    const balances = await family.balances();
    const fmt = (p: Person) => {
      const b = balances.get(p.id) ?? { spend: 0, save: 0, tithing: 0 };
      return `- ${p.displayName}: Spend ${dollars(b.spend)}, Save ${dollars(b.save)}, Tithing ${dollars(b.tithing)}`;
    };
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

const addEvent: AgentTool = {
  name: "add_event",
  status: "Adding to the calendar",
  pillar: "legacy",
  description:
    "Put an event on the family calendar. Convert words like 'Thursday at 5' into date and 24-hour time using the Now block. For kids and Leo this becomes a request Mom or Dad approve.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string", description: 'Short, e.g. "Rocky soccer practice"' },
      date: { type: "string", description: "YYYY-MM-DD" },
      time: { type: "string", description: "24-hour HH:MM, Mountain time" },
      detail: { type: "string", description: 'Optional, e.g. "Dad drives" or the place' },
    },
    required: ["title", "date", "time"],
    additionalProperties: false,
  },
  access: { parent: "direct", teen: "request", kid: "request" },
  async run(_ctx, input) {
    const title = read.str(input, "title", 80);
    const startsAt = denverToISO(read.str(input, "date", 10) ?? "", read.str(input, "time", 5) ?? "");
    if (!title || !startsAt) throw new ToolInputError("Need a title, a date (YYYY-MM-DD) and a 24-hour time (HH:MM).");
    await family.addEvent({ title, detail: read.str(input, "detail", 120), startsAt });
    return { content: `Added "${title}" on ${fmtWhen(startsAt)}.`, summary: `Added ${title}, ${fmtWhen(startsAt)}` };
  },
  async toRequest(ctx, input) {
    const startsAt = denverToISO(read.str(input, "date", 10) ?? "", read.str(input, "time", 5) ?? "");
    if (!read.str(input, "title") || !startsAt) throw new ToolInputError("Need a title, a date and a time.");
    return { kind: "event", summary: `${ctx.speaker.displayName} wants to add "${read.str(input, "title", 80)}" on ${fmtWhen(startsAt)}` };
  },
};

const removeEvent: AgentTool = {
  name: "remove_event",
  status: "Removing from the calendar",
  description: "Take an event off the family calendar. Get the id from get_calendar. The parent taps Confirm first.",
  input_schema: { type: "object", properties: { event_id: { type: "string" } }, required: ["event_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    const e = await findEvent(read.str(input, "event_id", 80));
    return `Remove "${e.title}" (${fmtWhen(e.startsAt)}) from the calendar`;
  },
  async run(_ctx, input) {
    const e = await findEvent(read.str(input, "event_id", 80));
    await family.removeEvent(e.id);
    return { content: `Removed "${e.title}".`, summary: `Removed ${e.title}, ${fmtWhen(e.startsAt)}` };
  },
};

async function findEvent(id: string | null) {
  const from = denverDayStart(addDays(todayISO(), -60));
  const to = denverDayStart(addDays(todayISO(), 400));
  const e = (await family.events(from, to)).find((x) => x.id === id);
  if (!e) throw new ToolInputError("No event with that id. Call get_calendar.");
  return e;
}

const createGig: AgentTool = {
  name: "create_gig",
  status: "Posting a gig",
  description:
    "Post a paid gig. Pay is in dollars. If to_family_goal is true, the pay goes to the shared family goal instead of the kid's Spend/Save/Tithing. A kid or Leo can use this to pitch a gig idea; it goes to Mom and Dad as a request.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string" },
      pay_dollars: { type: "number", minimum: 0, maximum: 500 },
      pillar: pillarProp,
      for_person: { type: "string", description: "Only this kid can claim it (first name). Leave out for anyone." },
      due: { type: "string", description: 'Plain words, e.g. "Saturday" or "This week"' },
      to_family_goal: { type: "boolean" },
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
    const familyGoal = read.bool(input, "to_family_goal") ? (await family.goals()).find((g) => g.personId === null) : null;
    await family.addGig({ title, payCents: pay, pillar, forPerson: forPerson?.id ?? null, goalId: familyGoal?.id ?? null, dueLabel: read.str(input, "due", 40) });
    const kids = ctx.people.filter((p) => p.role !== "parent" && (!forPerson || p.id === forPerson.id)).map((p) => p.id);
    await notify(kids, { title: "New gig", body: `${title}: ${dollars(pay)}`, url: "/" });
    return { content: `Posted "${title}" for ${dollars(pay)}${forPerson ? ` (only ${forPerson.displayName})` : ""}${familyGoal ? ` into ${familyGoal.title}` : ""}.`, summary: `Posted gig: ${title}, ${dollars(pay)}${forPerson ? ` for ${forPerson.displayName}` : ""}` };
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
  description: "Pay a finished gig (status done). Splits pay into Spend/Save/Tithing, or adds it to the gig's goal. The parent taps Confirm first.",
  input_schema: { type: "object", properties: { gig_id: { type: "string" } }, required: ["gig_id"], additionalProperties: false },
  access: { parent: "confirm" },
  async preview(ctx, input) {
    const gig = await doneGig(read.str(input, "gig_id", 80));
    return `Pay ${nameOf(ctx, gig.claimedBy)} ${dollars(gig.payCents)} for "${gig.title}"`;
  },
  async run(ctx, input) {
    const gig = await doneGig(read.str(input, "gig_id", 80));
    await family.payGig(gig.id);
    if (gig.claimedBy) await notify([gig.claimedBy], { title: "Payday", body: `${dollars(gig.payCents)} for ${gig.title}. Nice work.`, url: "/" });
    return { content: `Paid ${nameOf(ctx, gig.claimedBy)} ${dollars(gig.payCents)}.`, summary: `Paid ${nameOf(ctx, gig.claimedBy)} ${dollars(gig.payCents)} for ${gig.title}` };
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
    return `Take down "${gig.title}" (${dollars(gig.payCents)})`;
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
    'Create a goal, or update one by goal_id. A goal is for one person or for the whole family (person "family"). Use target_dollars for saving goals or target_count for a number to hit (e.g. juggle 50); best_count records a new personal best. Help people make goals specific and measurable. Kids and Leo: this becomes a request Mom and Dad approve.',
  input_schema: {
    type: "object",
    properties: {
      goal_id: { type: "string", description: "Only to update an existing goal" },
      person: { type: "string", description: 'First name, or "family". Leave out for yourself.' },
      title: { type: "string" },
      detail: { type: "string", description: "Why it matters, or the plan" },
      pillar: pillarProp,
      target_dollars: { type: "number", minimum: 0, maximum: 50000 },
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
    const td = read.num(input, "target_dollars");
    await family.saveGoal({
      id,
      personId: existing ? existing.personId : personId,
      title,
      detail: read.str(input, "detail", 300) ?? existing?.detail ?? null,
      pillar: pillar && PILLARS.includes(pillar) ? pillar : null,
      targetCents: td !== null ? Math.round(td * 100) : (existing?.targetCents ?? null),
      targetCount: read.num(input, "target_count") ?? existing?.targetCount ?? null,
      bestCount: read.num(input, "best_count") ?? existing?.bestCount ?? null,
    });
    const owner = (existing ? existing.personId : personId) ? nameOf(ctx, existing ? existing.personId : personId!) : "the family";
    return { content: `${existing ? "Updated" : "Set"} goal "${title}" for ${owner}.`, summary: `${existing ? "Updated" : "New"} goal for ${owner}: ${title}` };
  },
  async toRequest(ctx, input) {
    const title = read.str(input, "title", 80);
    if (!title) throw new ToolInputError("What's the goal?");
    const n = read.num(input, "target_count"), d = read.num(input, "target_dollars"), best = read.num(input, "best_count");
    const extra = best !== null && read.str(input, "goal_id") ? `, new best ${best}` : n ? `, target ${n}` : d ? `, save ${dollars(Math.round(d * 100))}` : "";
    return { kind: "goal", summary: `${ctx.speaker.displayName} ${read.str(input, "goal_id") ? "updated" : "set"} a goal: "${title}"${extra}` };
  },
};

const addToGoal: AgentTool = {
  name: "add_to_goal",
  status: "Adding to the goal",
  description: "Add dollars toward a saving goal (negative to take some back). Parents only.",
  input_schema: { type: "object", properties: { goal_id: { type: "string" }, dollars: { type: "number" } }, required: ["goal_id", "dollars"], additionalProperties: false },
  access: { parent: "direct" },
  async run(_ctx, input) {
    const goal = (await family.goals()).find((g) => g.id === read.str(input, "goal_id", 80));
    const d = read.num(input, "dollars");
    if (!goal || d === null || Math.abs(d) > 10000) throw new ToolInputError("Need a goal_id from get_goals and a dollar amount.");
    await family.addToGoal(goal.id, Math.round(d * 100));
    return { content: `${d >= 0 ? "Added" : "Took back"} ${dollars(Math.abs(Math.round(d * 100)))} on "${goal.title}".`, summary: `${d >= 0 ? "+" : "-"}${dollars(Math.abs(Math.round(d * 100)))} to ${goal.title}` };
  },
};

const addJob: AgentTool = {
  name: "add_job",
  status: "Adding a job",
  description: "Add a daily or weekly responsibility for someone. part: morning, afternoon, evening or weekly. weekday (0=Sun..6=Sat) only for weekly jobs.",
  input_schema: {
    type: "object",
    properties: {
      person: { type: "string", description: "First name" },
      title: { type: "string" },
      pillar: pillarProp,
      part: { type: "string", enum: PARTS },
      weekday: { type: "integer", minimum: 0, maximum: 6 },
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
    const wd = part === "weekly" ? read.num(input, "weekday") : null;
    await store.addResponsibility({ personId: p.id, title, pillar, part, weekday: wd });
    return { content: `Added "${title}" to ${p.displayName}'s ${PART_LABEL[part]} jobs.`, summary: `New job for ${p.displayName}: ${title} (${PART_LABEL[part]})` };
  },
};

const removeJob: AgentTool = {
  name: "remove_job",
  status: "Removing a job",
  description: "Remove a responsibility. Get the id from get_jobs_today. The parent taps Confirm first.",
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
    await notify(parentIds(ctx), { title: `${ctx.speaker.displayName} sent you something`, body: msg, url: "/scout" });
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
    await notify(parentIds(ctx), { title: `Check on ${ctx.speaker.displayName}`, body: summary, url: "/scout" });
    return { content: "Mom and Dad were notified.", summary: "Let Mom and Dad know" };
  },
};

export const coreTools: AgentTool[] = [
  getDay,
  familyToday,
  calendar,
  gigs,
  goals,
  money,
  markJob,
  mood,
  gigStepTool("claim"),
  gigStepTool("done"),
  gigStepTool("release"),
  addEvent,
  removeEvent,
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

