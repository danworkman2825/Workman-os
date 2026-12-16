import { calendar } from "@/lib/calendar/data";
import { feedIcs } from "@/lib/calendar/ics";
import { nameFor } from "@/lib/calendar/people";

/** The Workman family calendar as a subscription any iPhone (or the grandparents) can add. */
export async function GET(_: Request, ctx: RouteContext<"/api/calendar/feed/[token]">) {
  const { token: raw } = await ctx.params;
  const token = raw.replace(/\.ics$/i, "");
  const rows = await calendar.feed(token);
  if (!rows) return new Response("Not found", { status: 404 });
  // Supabase returns first names already; demo data has ids that are slugs.
  const { SEED_PEOPLE } = await import("@/lib/seed");
  const who = (ids: string[]) => ids.map((id) => { const n = nameFor(id, SEED_PEOPLE); return n === "Someone" ? id : n; }).join(", ");
  return new Response(feedIcs("Workman Family", rows, who), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="workman.ics"',
      "cache-control": "private, max-age=300",
    },
  });
}
