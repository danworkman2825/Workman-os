import { randomUUID } from "node:crypto";
import { allowedRedirect, APP_LIST, json } from "@/lib/connector/oauth";

// Dynamic client registration. Nothing is stored: the client id is only a label, and every
// authorization request is checked against the addresses in lib/connector/oauth.ts.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown } | null;
  // Some apps offer several addresses at once. Keep the ones we know and tell the app which those are.
  const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === "string" && allowedRedirect(u)) : [];
  if (!uris.length) {
    return json({ error: "invalid_redirect_uri", error_description: `Only ${APP_LIST} can connect to Workman OS.` }, 400);
  }
  return json(
    {
      client_id: `wos-${randomUUID()}`,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: typeof body?.client_name === "string" ? body.client_name.slice(0, 80) : "Connector",
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    201,
  );
}
