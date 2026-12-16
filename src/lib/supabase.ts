import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { supabaseFetch } from "./supabase-fetch";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

// Requests from the ChatGPT / Claude connector carry the parent's access token instead of cookies.
// Inside withBearer(), every supabaseServer() call acts as that signed-in parent, so RLS still applies.
const bearer = new AsyncLocalStorage<string>();

export function withBearer<T>(jwt: string, fn: () => Promise<T>): Promise<T> {
  return bearer.run(jwt, fn);
}

/** A client that isn't tied to this browser's cookies (connector sign-in, token refresh). */
export function supabaseDetached(jwt?: string) {
  const sb = createClient(SUPABASE_URL!, SUPABASE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: jwt ? { headers: { Authorization: `Bearer ${jwt}` }, fetch: supabaseFetch } : { fetch: supabaseFetch },
  });
  if (jwt) {
    const getUser = sb.auth.getUser.bind(sb.auth);
    sb.auth.getUser = (t?: string) => getUser(t ?? jwt);
  }
  return sb;
}

function cookieClient(store: Awaited<ReturnType<typeof cookies>>) {
  return createServerClient(SUPABASE_URL!, SUPABASE_KEY!, {
    global: { fetch: supabaseFetch },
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
}
type ServerClient = ReturnType<typeof cookieClient>;

/** One cookie client per request (React cache), shared by every data call in that request. */
const requestCookieClient = cache(async () => cookieClient(await cookies()));

export async function supabaseServer(): Promise<ServerClient> {
  const jwt = bearer.getStore();
  if (jwt) return supabaseDetached(jwt) as unknown as ServerClient;
  return requestCookieClient();
}

/**
 * The signed-in user's id, once per request. getClaims() checks the session JWT
 * locally against the project's signing keys (fetched once, then cached) instead of a
 * round trip to Supabase Auth like getUser(). It falls back to the server check by
 * itself if the project still signs with a shared secret.
 */
export async function authUserId(): Promise<string | null> {
  if (!hasSupabase) return null;
  const jwt = bearer.getStore();
  if (jwt) {
    const { data } = await supabaseDetached().auth.getClaims(jwt);
    return (data?.claims?.sub as string | undefined) ?? null;
  }
  return cookieUserId();
}
const cookieUserId = cache(async (): Promise<string | null> => {
  const sb = await requestCookieClient();
  const { data } = await sb.auth.getClaims();
  return (data?.claims?.sub as string | undefined) ?? null;
});
