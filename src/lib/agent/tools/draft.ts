import "server-only";
import { startLineup } from "@/app/draft/actions";
import { draftInfo } from "@/lib/draft";
import { PARTS, whenLabel } from "@/lib/jobs";
import { store } from "@/lib/store";
import type { Part, Person } from "@/lib/types";
import { daysProp, readDays } from "./core";
import { findPerson, read, ToolInputError, type AgentTool, type ToolContext } from "../registry";

/** Draft day for a parent's agent: who has each shared house job, and handing them all out in one go. */

const kidsOf = (ctx: ToolContext) => ctx.people.filter((p) => p.role === "teen" || p.role === "kid" || p.role === "little");
function kid(ctx: ToolContext, ref: unknown): Person {
  const p = findPerson(ctx.people, ref);
  if (!p || !kidsOf(ctx).includes(p)) throw new ToolInputError(`Say which kid with a first name: ${kidsOf(ctx).map((x) => x.displayName).join(", ")}.`);
  return p;
}

/** The same list Draft day shows: house jobs someone has, plus ones that are off everyone's list. */
async function houseJobs() {
  const [jobs, removed] = await Promise.all([store.responsibilities(), store.removedResponsibilities()]);
  const live = jobs.filter((j) => j.house);
  const taken = new Set(live.map((j) => j.title.toLowerCase()));
  const off = removed.filter((j) => {
    const t = j.title.toLowerCase();
    return j.house && !taken.has(t) && taken.add(t);
  });
  return { live, off };
}

const getHouseJobs: AgentTool = {
  name: "get_house_jobs",
  status: "Looking at the house jobs",
  description: "Draft day: every shared house job and who has it, the ones nobody has right now, and when the family last handed them out.",
  input_schema: { type: "object", properties: {}, additionalProperties: false },
  access: { parent: "direct" },
  async run(ctx) {
    const [{ live, off }, info] = await Promise.all([houseJobs(), draftInfo()]);
    const name = (id: string) => ctx.people.find((p) => p.id === id)?.displayName ?? "someone";
    return {
      content: [
        live.length ? `Handed out:\n${live.map((j) => `- ${name(j.personId)}: ${j.title} (${whenLabel(j)}) [id ${j.id}]`).join("\n")}` : "No house jobs are handed out.",
        off.length ? `Nobody has these:\n${off.map((j) => `- ${j.title} (${whenLabel(j)}) [id ${j.id}]`).join("\n")}` : "",
        `Last Draft day: ${info.lastOn ?? "never"}. Next one: ${info.nextOn ?? "not set"}.`,
      ].filter(Boolean).join("\n"),
    };
  },
};

const handOut: AgentTool = {
  name: "hand_out_house_jobs",
  status: "Handing out the house jobs",
  description: "Draft day: give shared house jobs to kids, all at once. Works for jobs a kid has now, jobs nobody has, and brand new ones. House jobs you leave out stay where they are. For a job that isn't a house job, use edit_job.",
  input_schema: {
    type: "object",
    properties: {
      jobs: {
        type: "array",
        maxItems: 200,
        items: { type: "object", properties: { job_id: { type: "string", description: "From get_house_jobs" }, person: { type: "string", description: "First name of the kid who gets it" } }, required: ["job_id", "person"], additionalProperties: false },
      },
      new_jobs: {
        type: "array",
        maxItems: 50,
        items: { type: "object", properties: { title: { type: "string" }, person: { type: "string", description: "First name" }, part: { type: "string", enum: PARTS }, days: daysProp }, required: ["title", "person", "part"], additionalProperties: false },
      },
      starts: { type: "string", enum: ["today", "tomorrow"], description: "When the new lineup starts. Default tomorrow." },
      again_in_days: { type: "integer", minimum: 1, maximum: 366, description: "Show a reminder on Home to do it again after this many days. Leave out for none." },
    },
    additionalProperties: false,
  },
  access: { parent: "direct" },
  async run(ctx, input) {
    const { live, off } = await houseJobs();
    const all = [...live, ...off];
    const rows = (key: string) => (Array.isArray(input[key]) ? (input[key] as Record<string, unknown>[]) : []);
    const lines: string[] = [];
    const moves = rows("jobs").map((x) => {
      const job = all.find((j) => j.id === read.str(x, "job_id", 80));
      if (!job) throw new ToolInputError("No house job with that id. Call get_house_jobs.");
      const p = kid(ctx, x.person);
      lines.push(`${p.displayName}: ${job.title}`);
      return { id: job.id, person: p.id };
    });
    if (new Set(moves.map((m) => m.id)).size !== moves.length) throw new ToolInputError("The same job is listed twice. Give each job to one kid.");
    const added = rows("new_jobs").map((x) => {
      const p = kid(ctx, x.person);
      const title = read.str(x, "title", 80);
      const part = read.str(x, "part") as Part | null;
      if (!title || !part || !PARTS.includes(part)) throw new ToolInputError(`Each new job needs a title and a part: ${PARTS.join(", ")}.`);
      lines.push(`${p.displayName}: ${title} (new)`);
      return { title, person: p.id, part, days: readDays(x) ?? null };
    });
    if (!lines.length) throw new ToolInputError("Send at least one job to hand out.");
    const starts = read.str(input, "starts") ?? "tomorrow";
    if (starts !== "today" && starts !== "tomorrow") throw new ToolInputError("starts must be today or tomorrow.");
    const r = await startLineup({ startsTomorrow: starts === "tomorrow", againIn: read.num(input, "again_in_days"), moves, added }, null);
    if (!r.ok) throw new ToolInputError(r.reason);
    return { content: `The lineup starts ${starts}:\n${lines.map((l) => `- ${l}`).join("\n")}`, summary: `Handed out ${lines.length} house job${lines.length === 1 ? "" : "s"}, starting ${starts}` };
  },
};

export const draftTools: AgentTool[] = [getHouseJobs, handOut];
