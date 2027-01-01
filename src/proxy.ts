import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/own-app";
import { supabaseFetch } from "@/lib/supabase-fetch";

// Keeps the Supabase session fresh and sends signed-out devices to /login.
// Without Supabase env vars (demo mode) it does nothing.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next();
  // The ChatGPT / Claude connector signs in with its own token, not this browser's cookies.
  const path = request.nextUrl.pathname;
  if (path.startsWith("/api/mcp") || path.startsWith("/oauth/") || path.startsWith("/.well-known/")) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    global: { fetch: supabaseFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // getClaims() refreshes an expiring session like getUser() did, but checks the JWT locally
  // (signing keys are fetched once and cached) instead of calling Supabase Auth on every request.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ?? null;

  // The sitter page and the calendar feed are opened without signing in (they check their own link token).
  // /my/ is the "put it on your phone" page: it shows no family data.
  const open = ["/login", "/sitter/", "/my/", "/api/calendar/feed/", "/api/warm"].some((p) => request.nextUrl.pathname.startsWith(p));
  if (!user && !open) {
    const login = new URL("/login", request.url);
    // Someone's own app opens to their page; come back to it after the code.
    const next = safeNext(path);
    if (next !== "/") login.searchParams.set("next", next);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|sw.js|manifest.webmanifest|.*\\.(?:png|svg|jpg|jpeg|webp|ico|txt)$).*)"],
};
