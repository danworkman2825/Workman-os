import { syncFamily } from "@/lib/calendar/sync";

export const maxDuration = 60;

/** Pages ping this every few minutes; it only talks to Apple when something is stale. */
export async function POST() {
  const r = await syncFamily();
  return Response.json(r, { headers: { "cache-control": "no-store" } });
}
