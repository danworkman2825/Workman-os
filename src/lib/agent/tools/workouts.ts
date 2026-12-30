import "server-only";
import { revalidatePath } from "next/cache";
import { finishToday, undoToday } from "@/app/train/actions";
import { getDays } from "@/lib/board";
import { backToPlan, bringBack, checkYouTube, putWorkoutAway, removedFor, removeFromPlan, saveWorkoutAs } from "@/lib/training/edit";
import { DOW, ownIdOf, slotOf } from "@/lib/training/customize";
import { sessionByKey, type Athlete } from "@/lib/training/engine";
import { athletes } from "@/lib/training/load";
import { cleanBlocks, clock, flatItems, moveKey, parseClock, parseYouTube, type Video, type Videos } from "@/lib/training/moves";
import { trainingToday } from "@/lib/training/today";
import { todayISO } from "@/lib/dates";
import type { Block, Session } from "@/lib/training/types";
import { workouts, type Workout } from "@/lib/training/workouts";
import type { Person } from "@/lib/types";
import { findPerson, read, ToolInputError, type AgentTool, type JsonSchema, type ToolContext, type ToolResult } from "../registry";

/** Kids' workouts for a parent's agent: read every move, build and change workouts, and put videos on moves. */

type Input = Record<string, unknown>;
const refresh = () => revalidatePath("/", "layout");
const obj = (properties: Record<string, unknown>, required: string[] = []): JsonSchema => ({ type: "object", properties, required, additionalProperties: false });
const did = (summary: string, extra = ""): ToolResult => ({ content: `${summary}.${extra}`, summary });

const personProp = { type: "string", description: "The kid's first name" };
const daysProp = { type: "array", items: { type: "integer", minimum: 0, maximum: 6 }, description: "0=Sun to 6=Sat. Empty: any day they like, as an extra." };
const clockProp = (what: string) => ({ type: "string", description: `${what}, like 0:45 or 1:20` });
const blocksProp = {
  type: "array",
  minItems: 1,
  maxItems: 12,
  description: "The whole workout in order, in parts such as Warm-up and Main. This replaces every move, so send all of them.",
  items: obj(
    {
      title: { type: "string", description: "Name of this part, e.g. Warm-up" },
      note: { type: "string", description: "One line about this part" },
      items: {
        type: "array",
        minItems: 1,
        maxItems: 40,
        items: obj(
          {
            name: { type: "string", description: "The move. Use the same name everywhere so its video follows it." },
            dose: { type: "string", description: 'How much, e.g. "3 x 30s", "2 min", "4 x 20m", "10 reps". "3 x" gives three circles to tap; seconds or minutes give a timer.' },
            cue: { type: "string", description: "How to do it, in one short kid-friendly line" },
            kind: { type: "string", enum: ["warmup", "sprint", "jump", "plyo", "lift", "skill", "core", "mobility", "game", "conditioning"] },
            rest: { type: "integer", minimum: 5, maximum: 900, description: "Seconds of rest between sets" },
            parent: { type: "string", description: "What the helping parent does, if anything" },
            test: { type: "string", description: "Only for tests: a metric key already in the plan. Keep it when you edit a move that has one." },
            video: { type: "string", description: "Optional YouTube link for this move" },
            video_start: clockProp("Where this move starts in the video"),
            video_end: clockProp("Where this move ends in the video"),
          },
          ["name", "dose"],
        ),
      },
    },
    ["title", "items"],
  ),
};

function kid(ctx: ToolContext, ref: unknown): Person {
  const p = findPerson(ctx.people, ref);
  if (!p || p.role === "parent") throw new ToolInputError(`Say which kid with a first name: ${ctx.people.filter((x) => x.role !== "parent").map((x) => x.displayName).join(", ")}.`);
  return p;
}
async function plan(p: Person): Promise<Athlete> {
  const a = (await athletes()).get(p.id);
  if (!a) throw new ToolInputError(`${p.displayName} has no training plan yet. Start one with set_training_plan first.`);
  return a;
}
async function saved(ctx: ToolContext, input: Input): Promise<Workout> {
  const w = (await workouts.all()).find((x) => x.id === read.str(input, "workout_id", 80) && !x.slot);
  if (!w) throw new ToolInputError("No saved workout with that id. Call get_kid_workouts for current ids.");
  return w;
}
const nameOf = (ctx: ToolContext, id: string) => ctx.people.find((p) => p.id === id)?.displayName ?? "someone";
const dayList = (days: number[]) => (days.length ? days.map((d) => DOW[d]).join(" ") : "any day");

function days(input: Input): number[] | null {
  if (!Array.isArray(input.days)) return null;
  const out = input.days.map(Number);
  if (out.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) throw new ToolInputError("days are numbers from 0 (Sun) to 6 (Sat).");
  return [...new Set(out)].sort();
}

const videoText = (v: Video) => `https://youtu.be/${v.id}${v.start ? ` from ${clock(v.start)}` : ""}${v.end ? ` to ${clock(v.end)}` : ""}${v.title ? ` (${v.title})` : ""}`;

/** Every move, word for word, in the shape edit_kid_workout takes back. */
function full(s: Pick<Session, "blocks">, videos: Videos): string {
  const lines = flatItems(s).flatMap((i) => (videos[moveKey(i.name)] ? [`  - ${i.name}: ${videoText(videos[moveKey(i.name)])}`] : []));
  return [`  blocks: ${JSON.stringify(s.blocks)}`, lines.length ? `  videos:\n${lines.join("\n")}` : "  videos: none yet"].join("\n");
}

/** Check a pasted link with YouTube before it goes in front of a kid. */
async function video(link: string, from: string | null, to: string | null, checked = new Map<string, Awaited<ReturnType<typeof checkYouTube>>>()): Promise<{ v: Video; note: string }> {
  const hit = parseYouTube(link);
  if (!hit) throw new ToolInputError(`"${link.slice(0, 80)}" isn't a YouTube link.`);
  const time = (raw: string | null, what: string) => {
    if (!raw) return null;
    const n = parseClock(raw);
    if (n === null) throw new ToolInputError(`Write ${what} like 0:45.`);
    return n;
  };
  const start = time(from, "start") ?? hit.start;
  const end = time(to, "end");
  if (end !== null && end <= (start ?? 0)) throw new ToolInputError("The end has to come after the start.");
  const ok = checked.get(hit.id) ?? (await checkYouTube(hit.id));
  checked.set(hit.id, ok);
  if (!ok.ok) throw new ToolInputError(ok.error);
  return { v: { id: hit.id, title: ok.title, start: start || null, end }, note: ok.sure ? "" : " YouTube didn't answer, so check that it plays in the app." };
}

/** The moves as the app stores them, plus any videos sent along with them. */
async function readBlocks(input: Input): Promise<{ blocks: Block[]; videos: Record<string, Video>; note: string } | null> {
  if (input.blocks === undefined) return null;
  const blocks = cleanBlocks(input.blocks);
  if (!blocks.length) throw new ToolInputError("Send at least one block with at least one move (name and dose).");
  const videos: Record<string, Video> = {};
  // Many moves often come from one video, so it's only looked up once.
  const checked = new Map<string, Awaited<ReturnType<typeof checkYouTube>>>();
  let note = "";
  for (const b of input.blocks as { items?: Input[] }[])
    for (const i of Array.isArray(b?.items) ? b.items : []) {
      const link = read.str(i, "video", 300);
      const name = read.str(i, "name", 120);
      if (!link || !name) continue;
      const r = await video(link, read.str(i, "video_start", 10), read.str(i, "video_end", 10), checked);
      videos[moveKey(name)] = r.v;
      note = r.note || note;
    }
  return { blocks, videos, note };
}

const getWorkouts: AgentTool = {
  name: "get_kid_workouts",
  status: "Reading the workouts",
  description:
    "A kid's workouts in full: today's joined-up workout, then every workout in a week with each move, amount, cue, rest, parent's job and video, the every-day routine, and workouts parents built (also ones put away). Gives the session_key and workout_id the other workout tools need.",
  input_schema: obj({ person: personProp, week: { type: "integer", minimum: 1, maximum: 52, description: "Week of the plan. Leave out for this week." } }, ["person"]),
  access: { parent: "direct" },
  async run(ctx, input) {
    const p = kid(ctx, input.person);
    const [a, list, videos, allDays] = await Promise.all([plan(p), workouts.all(), workouts.videos(), getDays()]);
    const n = read.num(input, "week") ?? Math.max(1, a.weekNo);
    const week = a.program.weeks[n - 1];
    if (!week) throw new ToolInputError(`${a.program.title} has ${a.program.weeks.length} weeks.`);
    const now = n === Math.max(1, a.weekNo);
    const day = allDays.find((d) => d.person.id === p.id);
    const today = day && trainingToday(a, day.items);
    const logged = new Map(a.recent.map((l) => [l.sessionKey, l.onDate]));
    const own = list.filter((w) => w.personId === p.id && !w.slot && !w.archived);
    const gone = removedFor(list, p.id, a.program.key);
    const head = (s: Session) => {
      const id = ownIdOf(s.key);
      const from = id ? `built by a parent, workout_id ${id}` : `${s.edited ? "from the plan, changed by a parent" : "from the plan"}, session_key ${s.key}`;
      return `- ${s.dow === undefined ? "Any day" : DOW[s.dow]}: ${s.title}, ${s.minutes} min${s.focus ? `, ${s.focus}` : ""} [${from}]${logged.has(s.key) ? ` done ${logged.get(s.key)}` : ""}`;
    };
    const daily = now ? a.daily?.session : null;
    return {
      content: [
        `${p.displayName}: ${a.program.title}, week ${n} of ${a.program.weeks.length} (${week.phase}).`,
        now ? `Today: ${today ? `${today.title}, ${today.minutes} min. ${today.parts.map((x, i) => `${i + 1}. ${x.title}${x.kind === "jobs" ? ` (fitness jobs: ${x.jobs.map((j) => `${j.title}, id ${j.id}`).join("; ")})` : x.jobs.length ? ` (also checks off: ${x.jobs.map((j) => `${j.title}, id ${j.id}`).join("; ")})` : ""}${x.done ? ", done" : ""}`).join(" ")}` : "rest day."}` : "",
        "Workouts:",
        ...week.sessions.filter((s) => !s.removed).map((s) => `${head(s)}\n${full(s, videos)}`),
        daily ? `Every day: ${daily.title}, ${daily.minutes} min${daily.edited ? ", changed by a parent" : ""} [session_key ${daily.key}]\n${full(daily, videos)}` : "",
        own.length ? `Built by parents:\n${own.map((w) => `- ${w.title}, ${dayList(w.days)} [workout_id ${w.id}]`).join("\n")}` : "",
        gone.length ? `Removed (restore_kid_workout brings one back):\n${gone.map((w) => `- ${w.title} [workout_id ${w.id}]`).join("\n")}` : "",
      ].filter(Boolean).join("\n"),
    };
  },
};

const addWorkout: AgentTool = {
  name: "add_kid_workout",
  status: "Building a workout",
  description: "Build a new workout for one or more kids, with every move, how much, a cue, rest and a YouTube video. To build one from a video, watch it and send each drill as a move, with the link in video and that drill's video_start and video_end. Only list drills you really saw or read; if you can't get into the video, say so instead of guessing. On its days it joins that day's workout. To change what the plan already has on a day, use edit_kid_workout so the day doesn't get longer.",
  input_schema: obj(
    { people: { type: "array", minItems: 1, items: personProp }, title: { type: "string" }, focus: { type: "string", description: "One line on what it's for" }, minutes: { type: "integer", minimum: 1, maximum: 180 }, days: daysProp, blocks: blocksProp },
    ["people", "title", "minutes", "days", "blocks"],
  ),
  access: { parent: "direct" },
  async run(ctx, input) {
    const kids = (Array.isArray(input.people) ? input.people : []).map((x) => kid(ctx, x));
    for (const k of kids) await plan(k);
    const b = await readBlocks(input);
    if (!b) throw new ToolInputError("Send blocks with the moves.");
    const on = days(input) ?? [];
    const title = read.str(input, "title", 80) ?? "";
    const r = await saveWorkoutAs(ctx.speaker.id, { personIds: kids.map((k) => k.id), scope: "on", title, focus: read.str(input, "focus", 160) ?? "", minutes: read.num(input, "minutes") ?? 0, days: on, blocks: b.blocks, videos: b.videos });
    if (!r.ok) throw new ToolInputError(r.error);
    return did(`Built "${title}" for ${kids.map((k) => k.displayName).join(" and ")}, ${dayList(on)}`, b.note);
  },
};

const editWorkout: AgentTool = {
  name: "edit_kid_workout",
  status: "Changing a workout",
  description:
    "Change a workout: its name, focus, minutes, or its moves. Works on one a parent built (workout_id), and on one from the plan or the every-day routine (person and session_key), for this_week or from_now_on. Send only what changes, but blocks replaces all the moves: read them with get_kid_workouts, change what you need and send them all back. The plan's own version is kept.",
  input_schema: obj({
    workout_id: { type: "string", description: "From get_kid_workouts" },
    person: personProp,
    session_key: { type: "string", description: "From get_kid_workouts" },
    scope: { type: "string", enum: ["this_week", "from_now_on"], description: "For a plan workout. Default this_week." },
    title: { type: "string" },
    focus: { type: "string" },
    minutes: { type: "integer", minimum: 1, maximum: 180 },
    days: { ...daysProp, description: `${daysProp.description} A plan workout takes exactly one day.` },
    blocks: blocksProp,
  }),
  access: { parent: "direct" },
  async run(ctx, input) {
    const own = read.str(input, "workout_id", 80) ? await saved(ctx, input) : null;
    const key = read.str(input, "session_key", 120);
    if (!own && !key) throw new ToolInputError("Send a workout_id, or a person and session_key. get_kid_workouts has them.");
    const p = own ? null : kid(ctx, input.person);
    const a = p && (await plan(p));
    const now = own ?? (a && slotOf(a.program, key!) ? sessionByKey(a.program, key!, a.plan.startedOn)?.session : null);
    if (!now) throw new ToolInputError("That session_key isn't in the plan. For a workout a parent built, use its workout_id.");
    const picked = days(input);
    if (!own && picked && picked.length !== 1) throw new ToolInputError("A plan workout sits on one day. For more days, build one with add_kid_workout.");
    const b = await readBlocks(input);
    const title = read.str(input, "title", 80) ?? now.title;
    const on = input.scope === "from_now_on";
    const r = await saveWorkoutAs(ctx.speaker.id, {
      personIds: [own?.personId ?? p!.id],
      workoutId: own?.id,
      sessionKey: own ? undefined : key!,
      scope: on ? "on" : "week",
      title,
      focus: typeof input.focus === "string" ? input.focus : now.focus,
      minutes: read.num(input, "minutes") ?? now.minutes,
      days: picked ?? own?.days ?? [],
      blocks: b?.blocks ?? now.blocks,
      videos: b?.videos ?? {},
    });
    if (!r.ok) throw new ToolInputError(r.error);
    return did(`Changed ${nameOf(ctx, own?.personId ?? p!.id)}'s "${title}"${own ? "" : on ? " from now on" : " for that week"}`, b?.note);
  },
};

/** Which workout to take out: one a parent built, or one from the plan. */
async function target(ctx: ToolContext, input: Input) {
  if (read.str(input, "workout_id", 80)) {
    const w = await saved(ctx, input);
    return { personId: w.personId, title: w.title, workoutId: w.id };
  }
  const key = read.str(input, "session_key", 120);
  if (!key) throw new ToolInputError("Send a workout_id, or a person and session_key. get_kid_workouts has them.");
  const p = kid(ctx, input.person);
  const a = await plan(p);
  const s = slotOf(a.program, key) && sessionByKey(a.program, key, a.plan.startedOn)?.session;
  if (!s || s.removed) throw new ToolInputError("That session_key isn't in the plan. Call get_kid_workouts.");
  return { personId: p.id, title: s.title, sessionKey: key };
}

const removeWorkout: AgentTool = {
  name: "remove_kid_workout",
  status: "Removing a workout",
  description: "Take a workout out so it stops showing: one a parent built (workout_id), or one from the plan or the every-day routine (person and session_key), from that week on. Nothing is deleted: restore_kid_workout brings it back, and finished ones stay in the log. The parent taps Confirm first.",
  input_schema: obj({ workout_id: { type: "string", description: "From get_kid_workouts" }, person: personProp, session_key: { type: "string", description: "From get_kid_workouts" } }),
  access: { parent: "confirm" },
  async preview(ctx, input) {
    const t = await target(ctx, input);
    return `Remove ${nameOf(ctx, t.personId)}'s "${t.title}"`;
  },
  async run(ctx, input) {
    const t = await target(ctx, input);
    if (t.workoutId) await putWorkoutAway(t.workoutId, true);
    else await removeFromPlan(ctx.speaker.id, t.personId, t.sessionKey!);
    return did(`Removed ${nameOf(ctx, t.personId)}'s "${t.title}"`);
  },
};

const restoreWorkout: AgentTool = {
  name: "restore_kid_workout",
  status: "Bringing a workout back",
  description: "Bring back a workout that was removed.",
  input_schema: obj({ workout_id: { type: "string", description: "From the Removed list in get_kid_workouts" } }, ["workout_id"]),
  access: { parent: "direct" },
  async run(ctx, input) {
    const [list, all] = await Promise.all([workouts.all(), athletes()]);
    const w = list.find((x) => x.id === read.str(input, "workout_id", 80));
    if (!w || !removedFor(list, w.personId, all.get(w.personId)?.program.key ?? "").includes(w)) throw new ToolInputError("No removed workout with that id. Call get_kid_workouts.");
    await bringBack(w.id);
    return did(`Brought back ${nameOf(ctx, w.personId)}'s "${w.title}"`);
  },
};

async function original(ctx: ToolContext, input: Input) {
  const p = kid(ctx, input.person);
  const a = await plan(p);
  const key = read.str(input, "session_key", 120) ?? "";
  const s = slotOf(a.program, key) && sessionByKey(a.program, key, a.plan.startedOn)?.session;
  if (!s) throw new ToolInputError("That session_key isn't in the plan. Call get_kid_workouts.");
  if (!s.edited) throw new ToolInputError(`"${s.title}" is already the plan's own version.`);
  return { p, key, s };
}

const resetWorkout: AgentTool = {
  name: "reset_kid_workout",
  status: "Going back to the plan",
  description: "Drop the parents' changes to a plan workout or the every-day routine and use the plan's own version again from that week on. The parent taps Confirm first.",
  input_schema: obj({ person: personProp, session_key: { type: "string", description: "From get_kid_workouts" } }, ["person", "session_key"]),
  access: { parent: "confirm" },
  async preview(ctx, input) {
    const { p, s } = await original(ctx, input);
    return `Use the plan's own version of ${p.displayName}'s "${s.title}" again`;
  },
  async run(ctx, input) {
    const { p, key, s } = await original(ctx, input);
    await backToPlan(p.id, key);
    return did(`${p.displayName}'s "${s.title}" is back to the plan's own version`);
  },
};

async function todays(ctx: ToolContext, input: Input) {
  const p = kid(ctx, input.person);
  const [a, allDays] = await Promise.all([athletes().then((all) => all.get(p.id)), getDays()]);
  const day = allDays.find((d) => d.person.id === p.id);
  return { p, today: day ? trainingToday(a, day.items) : null };
}

const finishWorkoutToday: AgentTool = {
  name: "finish_kid_workout",
  status: "Finishing today's workout",
  description:
    "Mark a kid's whole workout for today as done in one go: the planned workout, the every-day routine and the fitness jobs. Use when they did all of it. For only part of it, use log_training or mark_job. Body \"pain\" alerts the other parent.",
  input_schema: obj(
    {
      person: personProp,
      effort: { type: "integer", minimum: 1, maximum: 10 },
      body: { type: "string", enum: ["fresh", "good", "sore", "pain"] },
      note: { type: "string" },
      marks: { type: "object", description: 'Test results by metric key from get_training, e.g. {"fly30": "3.9"}', additionalProperties: { type: "string" } },
    },
    ["person"],
  ),
  access: { parent: "direct" },
  async run(ctx, input) {
    const { p, today } = await todays(ctx, input);
    if (!today) throw new ToolInputError(`${p.displayName} has no workout today.`);
    if (today.done) return { content: `${p.displayName}'s workout for today was already done.` };
    const marks = typeof input.marks === "object" && input.marks ? Object.fromEntries(Object.entries(input.marks).map(([k, v]) => [k, String(v)])) : {};
    const r = await finishToday({ personId: p.id, date: todayISO(), ticked: today.parts.flatMap((x) => x.keys), effort: read.num(input, "effort"), body: read.str(input, "body", 10), note: read.str(input, "note", 500), marks });
    if (!r.ok) throw new ToolInputError(r.error);
    return did(`${p.displayName} finished today's workout: ${today.title}`, r.prs.length ? ` New best: ${r.prs.join(", ")}!` : "");
  },
};

const undoWorkoutToday: AgentTool = {
  name: "undo_kid_workout",
  status: "Taking back today's workout",
  description: "Take back a kid's workout that was marked done today by mistake: the planned workout, the every-day routine, the fitness jobs, and any test results saved with them. The parent taps Confirm first.",
  input_schema: obj({ person: personProp }, ["person"]),
  access: { parent: "confirm" },
  async preview(ctx, input) {
    return `Take back ${(await todays(ctx, input)).p.displayName}'s workout for today`;
  },
  async run(ctx, input) {
    const { p, today } = await todays(ctx, input);
    if (!today?.parts.some((x) => x.done || x.jobs.some((j) => j.done))) throw new ToolInputError(`Nothing in ${p.displayName}'s workout is marked done today.`);
    await undoToday(p.id);
    return did(`Took back ${p.displayName}'s workout for today`);
  },
};

/** Every move a kid could see right now, by key: this week's workouts, the every-day routine and fitness jobs. */
async function currentMoves(ctx: ToolContext) {
  const [all, allDays] = await Promise.all([athletes(), getDays()]);
  const out = new Map<string, { name: string; who: Set<string> }>();
  for (const [id, a] of all) {
    const day = allDays.find((d) => d.person.id === id);
    const today = day && trainingToday(a, day.items);
    for (const s of [...a.sessions, ...a.extras, ...(a.daily ? [a.daily.session] : []), ...(today ? [today.session] : [])])
      for (const i of flatItems(s)) {
        const k = moveKey(i.name);
        if (!out.has(k)) out.set(k, { name: i.name, who: new Set() });
        out.get(k)!.who.add(nameOf(ctx, id));
      }
  }
  return out;
}

const listVideos: AgentTool = {
  name: "list_move_videos",
  status: "Checking the videos",
  description: "The YouTube video on each move, and this week's moves that don't have one yet.",
  input_schema: obj({}),
  access: { parent: "direct" },
  async run(ctx) {
    const [videos, moves] = await Promise.all([workouts.videos(), currentMoves(ctx)]);
    const has = Object.entries(videos).map(([k, v]) => `- ${moves.get(k)?.name ?? k}: ${videoText(v)}`);
    const none = [...moves].filter(([k]) => !videos[k]).map(([, m]) => `- ${m.name} (${[...m.who].join(", ")})`);
    return { content: [`Videos:`, ...(has.length ? has : ["- None yet."]), "No video yet:", ...(none.length ? none : ["- Every move this week has one."])].join("\n") };
  },
};

const setVideo: AgentTool = {
  name: "set_move_video",
  status: "Adding a video",
  description: "Put a YouTube video on a move, or swap the one it has. It shows in every workout with that move, for every kid. Also works for fitness jobs: the job \"20 pushups\" is the move Pushups. Pick short, clear, kid-safe how-to videos that play in other apps, and only use a link you found or were given, never one from memory.",
  input_schema: obj({ move: { type: "string", description: "The move's name, as get_kid_workouts or list_move_videos shows it" }, url: { type: "string", description: "YouTube link" }, start: clockProp("Where to start"), end: clockProp("Where to stop") }, ["move", "url"]),
  access: { parent: "direct" },
  async run(ctx, input) {
    const move = read.str(input, "move", 120);
    const url = read.str(input, "url", 300);
    if (!move || !url) throw new ToolInputError("Need the move and a YouTube link.");
    const { v, note } = await video(url, read.str(input, "start", 10), read.str(input, "end", 10));
    const known = (await currentMoves(ctx)).get(moveKey(move));
    await workouts.setVideo(moveKey(move), v);
    refresh();
    return did(`Put ${v.title ? `"${v.title}"` : "a video"} on ${known?.name ?? move}`, `${known ? "" : " No workout this week has a move with that name, so check the spelling."}${note}`);
  },
};

const removeVideo: AgentTool = {
  name: "remove_move_video",
  status: "Taking a video off",
  description: "Take the video off a move, in every workout that has it. The parent taps Confirm first.",
  input_schema: obj({ move: { type: "string", description: "The move's name, from list_move_videos" } }, ["move"]),
  access: { parent: "confirm" },
  async preview(_ctx, input) {
    return `Take the video off ${read.str(input, "move", 120) ?? "that move"}`;
  },
  async run(_ctx, input) {
    const move = read.str(input, "move", 120) ?? "";
    if (!(await workouts.videos())[moveKey(move)]) throw new ToolInputError("That move has no video. Call list_move_videos.");
    await workouts.setVideo(moveKey(move), null);
    refresh();
    return did(`Took the video off ${move}`);
  },
};

export const workoutTools: AgentTool[] = [getWorkouts, addWorkout, editWorkout, removeWorkout, restoreWorkout, resetWorkout, finishWorkoutToday, undoWorkoutToday, listVideos, setVideo, removeVideo];
