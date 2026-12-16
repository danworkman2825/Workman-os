"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { agentDb } from "@/lib/agent/db";
import { FRESH_COOKIE } from "@/lib/agent/prompt";
import { agentRole, ToolInputError, type ToolContext } from "@/lib/agent/registry";
import { currentSpeaker } from "@/lib/agent/speaker";
import { toolByName } from "@/lib/agent/tools";
import { notify } from "@/lib/push";

type Result = { ok: true; summary: string } | { ok: false; message: string };

/** The person taps Confirm on something Jarvis proposed (paying a gig, deleting an event...). */
export async function confirmAction(actionId: string): Promise<Result> {
  const { speaker, people } = await currentSpeaker();
  const action = await agentDb.action(actionId);
  if (!speaker || !action || action.personId !== speaker.id) return { ok: false, message: "That isn't yours to confirm." };
  if (action.status !== "proposed") return { ok: false, message: "Already handled." };
  const tool = toolByName(action.tool);
  const role = agentRole(speaker);
  if (!tool || !role || tool.access[role] !== "confirm") return { ok: false, message: "Not allowed." };
  const ctx: ToolContext = { speaker, people, conversationId: action.conversationId ?? "" };
  try {
    const res = await tool.run(ctx, action.input);
    const summary = res.summary ?? action.summary;
    await agentDb.setActionStatus(action.id, "confirmed", summary);
    if (action.conversationId) await agentDb.append(speaker.id, action.conversationId, "user", [{ type: "text", text: `<app>${speaker.displayName} tapped Confirm. Done: ${summary}.</app>` }]);
    revalidatePath("/", "layout");
    return { ok: true, summary };
  } catch (e) {
    await agentDb.setActionStatus(action.id, "failed");
    return { ok: false, message: e instanceof ToolInputError ? e.message : "That didn't save. Try again from your phone." };
  }
}

export async function cancelAction(actionId: string): Promise<Result> {
  const { speaker } = await currentSpeaker();
  const action = await agentDb.action(actionId);
  if (!speaker || !action || action.personId !== speaker.id || action.status !== "proposed") return { ok: false, message: "Already handled." };
  await agentDb.setActionStatus(action.id, "cancelled");
  if (action.conversationId) await agentDb.append(speaker.id, action.conversationId, "user", [{ type: "text", text: `<app>${speaker.displayName} tapped Cancel. Nothing changed: ${action.summary}.</app>` }]);
  return { ok: true, summary: action.summary };
}

/** A parent says yes or not now to something a kid asked for through Jarvis. */
export async function decideRequest(requestId: string, yes: boolean): Promise<Result> {
  const { speaker, people } = await currentSpeaker();
  if (!speaker || speaker.role !== "parent") return { ok: false, message: "Parents only." };
  const req = await agentDb.request(requestId);
  if (!req || req.status !== "open") return { ok: false, message: "Already answered." };
  const kid = people.find((p) => p.id === req.fromPerson);
  let summary = req.summary;
  if (yes && req.payload.tool) {
    const tool = toolByName(req.payload.tool);
    if (!tool || !tool.access.parent) return { ok: false, message: "Can't do that one from here." };
    try {
      const res = await tool.run({ speaker, people, conversationId: "" }, req.payload.input ?? {});
      summary = res.summary ?? summary;
      await agentDb.logAction({ personId: speaker.id, conversationId: null, tool: tool.name, input: req.payload.input ?? {}, summary: `Approved for ${kid?.displayName ?? "a kid"}: ${summary}`, status: "done" });
    } catch (e) {
      return { ok: false, message: e instanceof ToolInputError ? e.message : "That didn't save. Try again from your phone." };
    }
  }
  await agentDb.decideRequest(req.id, yes ? "approved" : "declined", speaker.id);
  if (kid)
    await notify([kid.id], !req.payload.tool
      ? { title: `${speaker.displayName} saw your message`, body: req.summary.replace(`${kid.displayName}: `, ""), url: "/jarvis" }
      : {
          title: yes ? `${speaker.displayName} said yes` : `${speaker.displayName} saw your request`,
          body: yes ? summary : `Not this time: ${req.summary.replace(`${kid.displayName} `, "")}. Talk it over together.`,
          url: "/jarvis",
        });
  // No revalidate here: the card stays on screen showing what happened. Every page reads fresh data on load.
  return { ok: true, summary };
}

export async function newChat() {
  const { speaker } = await currentSpeaker();
  if (!speaker) return;
  (await cookies()).set(FRESH_COOKIE, speaker.id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 12 });
  revalidatePath("/jarvis");
}
