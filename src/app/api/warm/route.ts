import { authUserId, hasSupabase } from "@/lib/supabase";

// Pinged by the app when it opens or comes back to the screen. It boots a server instance and
// opens the database connection while the person is still looking at the screen, so their first
// tap doesn't pay the start-up cost. Does no work beyond reading who's signed in.
export async function GET() {
  if (hasSupabase) await authUserId().catch(() => null);
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
