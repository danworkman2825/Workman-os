// Fake Supabase: fixed latency per request, counts calls, serves a signed-in parent.
import http from "node:http";
import { generateKeyPairSync, createSign } from "node:crypto";
import fs from "node:fs";
const DELAY = Number(process.env.DELAY ?? 240);
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "ES256", use: "sig" };
const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const UID = "11111111-1111-1111-1111-111111111111";
const now = Math.floor(Date.now() / 1000);
const claims = { sub: UID, aud: "authenticated", role: "authenticated", exp: now + 86400, iat: now, iss: "http://127.0.0.1:54321/auth/v1", email: "dad@example.com", session_id: "s1", aal: "aal1" };
const head = { alg: "ES256", kid: "k1", typ: "JWT" };
const input = `${b64(head)}.${b64(claims)}`;
const sig = createSign("SHA256").update(input).sign({ key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
const token = `${input}.${sig}`;
const user = { id: UID, aud: "authenticated", role: "authenticated", email: "dad@example.com", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
const session = { access_token: token, refresh_token: "r", expires_at: now + 86400, expires_in: 86400, token_type: "bearer", user };
fs.writeFileSync("cookie.txt", `sb-127-auth-token=base64-${b64(session)}`);
const P = (id, slug, name, role, auth = null) => ({ id, slug, display_name: name, initials: name.slice(0, 2).toUpperCase(), role, sort_order: 0, auth_user_id: auth, active: true });
const people = [P("p-dad", "dad", "Dad", "parent", UID), P("p-mom", "mom", "Mom", "parent"), P("p-leo", "leo", "Leo", "teen"), P("p-rocky", "rocky", "Rocky", "kid")];
let log = [];
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/__count") { res.end(JSON.stringify(log)); log = []; return; }
  log.push({ t: Date.now(), p: u.pathname });
  setTimeout(() => {
    res.setHeader("content-type", "application/json");
    const one = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    let body = [];
    if (u.pathname.endsWith("/jwks.json")) body = { keys: [jwk] };
    else if (u.pathname === "/auth/v1/user") body = user;
    else if (u.pathname === "/rest/v1/wos_people") body = u.searchParams.get("auth_user_id") ? [{ id: "p-dad", family_id: "f1" }] : people;
    else if (u.pathname === "/rest/v1/rpc/wos_people_with_pin") body = people.map((p) => ({ id: p.id }));
    else if (u.pathname.startsWith("/rest/v1/rpc/")) body = null;
    if (one) body = Array.isArray(body) ? (body[0] ?? null) : body;
    if (one && body === null) { res.statusCode = 406; body = { code: "PGRST116", message: "no rows" }; }
    res.end(JSON.stringify(body));
  }, DELAY);
}).listen(54321, () => console.log("mock up"));
