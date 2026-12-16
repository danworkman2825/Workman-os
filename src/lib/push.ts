import "server-only";
import * as webpush from "web-push";
import { hasSupabase, supabaseServer } from "./supabase";

const PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const PRIVATE = process.env.VAPID_PRIVATE_KEY;
export const pushReady = Boolean(hasSupabase && PUBLIC && PRIVATE);

if (pushReady) webpush.setVapidDetails("mailto:noreply@workman.family", PUBLIC!, PRIVATE!);

export type PushMessage = { title: string; body: string; url?: string };

/** Notify every device the given people turned notifications on for. Never throws. Returns how many devices it reached. */
export async function notify(personIds: string[], msg: PushMessage): Promise<number> {
  if (!pushReady || personIds.length === 0) return 0;
  let sent = 0;
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("wos_push_targets", { p_people: personIds });
    await Promise.all(
      (data ?? []).map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg));
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await sb.rpc("wos_push_forget", { p_endpoint: s.endpoint });
        }
      }),
    );
  } catch {
    // A failed notification must never break checking off a job.
  }
  return sent;
}
