import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * OAuth for the Workman OS connector (ChatGPT, Claude, Grok, Grok Bot, Cursor, and agents on a parent's own computer).
 * Workman OS is its own authorization server. The tokens it hands out ARE the parent's
 * Supabase session (a separate one, made by an email code on the consent screen), so
 * nothing long-lived is stored here and row security works the same as on a phone.
 */

export const SCOPE = "family";
const CODE_TTL_MS = 2 * 60 * 1000;

/**
 * The apps that may connect, and the exact address each one sends the parent back to. The sign-in
 * code goes to that address, so a new app is added here on purpose, never by pattern-matching a host.
 */
const APPS: { name: string; redirects: RegExp[] }[] = [
  { name: "ChatGPT", redirects: [/^https:\/\/chatgpt\.com\/connector_platform_oauth_redirect$/, /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]+$/] },
  { name: "Claude", redirects: [/^https:\/\/(claude\.ai|claude\.com)\/api\/mcp\/auth_callback$/] },
  { name: "Grok", redirects: [/^https:\/\/grok\.com\/connectors-oauth-exchange-code\/?$/] },
  // Grok Bot runs on Cursor's cloud agents, so the two share a callback address.
  { name: "Grok Bot or Cursor", redirects: [/^https:\/\/www\.cursor\.com\/agents\/mcp\/oauth\/callback$/, /^cursor:\/\/anysphere\.cursor-mcp\/oauth\/callback$/] },
  // A program on the parent's own computer (RFC 8252 loopback). The code never leaves that machine.
  { name: "An app on this computer", redirects: [/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/] },
];
export const appFor = (uri: string) => APPS.find((a) => a.redirects.some((r) => r.test(uri)))?.name ?? null;
export const allowedRedirect = (uri: string) => appFor(uri) !== null;
export const APP_LIST = "ChatGPT, Claude, Grok, Grok Bot, Cursor and apps on your own computer";

/** Which agent is calling, for the change log. */
export function callerName(userAgent: string) {
  const known: [RegExp, string][] = [[/claude|anthropic/i, "Claude"], [/openai|chatgpt/i, "ChatGPT"], [/grok|xai/i, "Grok"], [/cursor/i, "Grok Bot or Cursor"]];
  return known.find(([re]) => re.test(userAgent))?.[1] ?? "a connected agent";
}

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
