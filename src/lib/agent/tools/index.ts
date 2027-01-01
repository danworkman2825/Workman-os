import "server-only";
import type { AgentRole, AgentTool } from "../registry";
import { coreTools } from "./core";
import { featureTools } from "./features";
import { moreTools } from "./more";
import { calendarTools } from "./calendar";
import { readingTools } from "./reading";
import { parentTools } from "./parents";
import { workoutTools } from "./workouts";
import { draftTools } from "./draft";
import { schoolTools } from "./school";
import { calendarSetupTools } from "./calendar-setup";

/**
 * Every tool Jarvis knows. Feature threads (calendar sync, training, gym, MVSCL check-ins) add their
 * own file next to core.ts and spread it in here. Order is fixed so the prompt cache stays warm.
 */
export const ALL_TOOLS: AgentTool[] = [...coreTools, ...featureTools, ...calendarTools, ...moreTools, ...readingTools, ...parentTools, ...workoutTools, ...calendarSetupTools, ...draftTools, ...schoolTools];

export function toolsFor(role: AgentRole): AgentTool[] {
  return ALL_TOOLS.filter((t) => t.access[role]);
}

export function toolByName(name: string): AgentTool | undefined {
  return ALL_TOOLS.find((t) => t.name === name);
}
