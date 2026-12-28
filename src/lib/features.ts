import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { hasSupabase, supabaseServer } from "./supabase";

/**
 * The app runs as a simple core version: Today, Calendar, Train, Goals and Wellbeing.
 * Everything else is switched off, not deleted. A parent turns any of these back on
 * from the Parents page when the basics are sticking.
 */
export const EXTRAS = ["prizes", "reading", "mvscl", "faith", "jarvis"] as const;
export type Extra = (typeof EXTRAS)[number];
export type Features = Record<Extra, boolean>;

export const EXTRA_INFO: Record<Extra, { label: string; note: string }> = {
  prizes: { label: "Prize store", note: "Kids spend points on prizes" },
  reading: { label: "Reading", note: "Finished books build a family tower toward rewards" },
  mvscl: { label: "MVSCL", note: "Pillar dashboard, habits and the Sunday review" },
  faith: { label: "Come, Follow Me", note: "The weekly lesson on the kitchen board" },
  jarvis: { label: "Jarvis", note: "The in-app assistant" },
};

const OFF: Features = { prizes: false, reading: false, mvscl: false, faith: false, jarvis: false };

const g = globalThis as unknown as { __wosFeatures?: Partial<Features> };

export const features = cache(async (): Promise<Features> => {
  if (!hasSupabase) return { ...OFF, ...(g.__wosFeatures ?? {}) };
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from("wos_families").select("features").limit(1).maybeSingle();
    return { ...OFF, ...((data?.features as Partial<Features>) ?? {}) };
  } catch {
    return OFF;
  }
});

export async function setFeature(key: Extra, on: boolean) {
  if (!hasSupabase) {
    g.__wosFeatures = { ...(g.__wosFeatures ?? {}), [key]: on };
    return;
  }
  const sb = await supabaseServer();
  const { error } = await sb.rpc("wos_set_feature", { p_key: key, p_on: on });
  if (error) throw error;
}

/** Put at the top of a page that belongs to a switched-off feature. */
export async function requireFeature(key: Extra) {
  if (!(await features())[key]) redirect("/");
}
