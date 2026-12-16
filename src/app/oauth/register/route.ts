import { randomUUID } from "node:crypto";
import { allowedRedirect, json } from "@/lib/connector/oauth";

// Dynamic client registration. Nothing is stored: the client id is only a label, and every
// authorization request is checked against the allowed ChatGPT / Claude redirect addresses.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown } | null;
  const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length || !uris.every(allowedRedirect)) {
    return json({ error: "invalid_redirect_uri", error_description: "Only ChatGPT and Claude connectors can connect to Workman OS." }, 400);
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
