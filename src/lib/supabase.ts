import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** One Supabase client per request (React cache), shared by every data call in that request. */
export const supabaseServer = cache(async () => {
  const store = await cookies();
  return createServerClient(SUPABASE_URL!, SUPABASE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
});

/**
 * The signed-in user's id, once per request. getClaims() checks the session JWT
 * locally against the project's signing keys (cached), instead of a round trip to
 * Supabase Auth on every call like getUser(). It falls back to the server check by itself
 * if the project still signs with a shared secret.
 */
export const authUserId = cache(async (): Promise<string | null> => {
  if (!hasSupabase) return null;
  const sb = await supabaseServer();
  const { data } = await sb.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});
