import { authUserId, hasSupabase } from "@/lib/supabase";
import { APP_VERSION, VERSION_HEADER } from "@/lib/version";

// Pinged by the app when it opens or comes back to the screen. It boots a server instance and
// opens the database connection while the person is still looking at the screen, so their first
// tap doesn't pay the start-up cost. Does no work beyond reading who's signed in.
// It also says which version is live, so an app left open knows to reload (components/stay-current.tsx).
export async function GET() {
  if (hasSupabase) await authUserId().catch(() => null);
  return new Response(null, { status: 204, headers: { "cache-control": "no-store", [VERSION_HEADER]: APP_VERSION } });
}
