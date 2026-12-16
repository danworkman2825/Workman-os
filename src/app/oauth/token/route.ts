import { json, openCode, pkceOk, SCOPE } from "@/lib/connector/oauth";
import { hasSupabase, supabaseDetached } from "@/lib/supabase";

const fail = (error: string, error_description: string, status = 400) => json({ error, error_description }, status);

export async function POST(req: Request) {
  const text = await req.text();
  const ct = req.headers.get("content-type") ?? "";
  const f: Record<string, string> = ct.includes("application/json")
    ? Object.fromEntries(Object.entries(JSON.parse(text || "{}")).map(([k, v]) => [k, String(v)]))
    : Object.fromEntries(new URLSearchParams(text));

  if (f.grant_type === "authorization_code") {
    const p = f.code ? openCode(f.code) : null;
    if (!p) return fail("invalid_grant", "That sign-in expired. Connect again.");
    if (f.redirect_uri && f.redirect_uri !== p.redirectUri) return fail("invalid_grant", "Redirect address doesn't match.");
    if (!f.code_verifier || !pkceOk(f.code_verifier, p.challenge)) return fail("invalid_grant", "PKCE check failed.");
    return json({ access_token: p.access, token_type: "Bearer", expires_in: p.expiresIn, refresh_token: p.refresh, scope: SCOPE });
  }

  if (f.grant_type === "refresh_token") {
    if (!hasSupabase) return fail("server_error", "Workman OS isn't connected to its database.", 503);
    if (!f.refresh_token) return fail("invalid_request", "Missing refresh_token.");
    const { data, error } = await supabaseDetached().auth.refreshSession({ refresh_token: f.refresh_token });
    if (error || !data.session) return fail("invalid_grant", "Sign in again to reconnect.");
    const s = data.session;
    return json({ access_token: s.access_token, token_type: "Bearer", expires_in: s.expires_in, refresh_token: s.refresh_token, scope: SCOPE });
  }

  return fail("unsupported_grant_type", "Use authorization_code or refresh_token.");
}
