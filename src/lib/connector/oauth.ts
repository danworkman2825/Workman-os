import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * OAuth for the Workman OS connector (ChatGPT developer mode, Claude custom connectors).
 * Workman OS is its own authorization server. The tokens it hands out ARE the parent's
 * Supabase session (a separate one, made by an email code on the consent screen), so
 * nothing long-lived is stored here and row security works the same as on a phone.
 */

export const SCOPE = "family";
const CODE_TTL_MS = 2 * 60 * 1000;

/** Where a connector may send the parent back after they approve. */
const REDIRECTS = [
  /^https:\/\/chatgpt\.com\/connector_platform_oauth_redirect$/,
  /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]+$/,
  /^https:\/\/(claude\.ai|claude\.com)\/api\/mcp\/auth_callback$/,
];
export const allowedRedirect = (uri: string) => REDIRECTS.some((r) => r.test(uri));

export function origin(req: Request) {
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(req.url).host;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
export const mcpUrl = (base: string) => `${base}/api/mcp`;

function key() {
  const s = process.env.WOS_SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("WOS_SESSION_SECRET is not set");
  return createHash("sha256").update(`wos-connector-code:${s ?? "dev-only-secret-change-me"}`).digest();
}

export type CodePayload = {
  access: string;
  refresh: string;
  expiresIn: number;
  challenge: string;
  redirectUri: string;
  clientId: string;
  exp: number;
};

/** The authorization code is the sealed session itself, good for two minutes, bound by PKCE. */
export function sealCode(p: Omit<CodePayload, "exp">): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify({ ...p, exp: Date.now() + CODE_TTL_MS })), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function openCode(code: string): CodePayload | null {
  try {
    const raw = Buffer.from(code, "base64url");
    const d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    const p = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString()) as CodePayload;
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}

export function pkceOk(verifier: string, challenge: string) {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const want = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const got = Buffer.from(challenge);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*", ...extra },
  });
}

export function authServerMetadata(base: string) {
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    scopes_supported: [SCOPE],
  };
}

export function protectedResourceMetadata(base: string) {
  return {
    resource: mcpUrl(base),
    authorization_servers: [base],
    scopes_supported: [SCOPE],
    resource_name: "Workman OS",
  };
}
