import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

// App-specific passwords are stored AES-256-GCM encrypted. The key never leaves the server:
// WOS_CALENDAR_KEY if set, otherwise derived from WOS_SESSION_SECRET.
function key(): Buffer {
  const base = process.env.WOS_CALENDAR_KEY ?? process.env.WOS_SESSION_SECRET ?? "dev-only-secret-change-me";
  return Buffer.from(hkdfSync("sha256", base, "workman-os", "calendar-secrets-v1", 32));
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function unseal(sealed: string): string {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1") throw new Error("Unknown secret format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}

export function newToken(): string {
  return randomBytes(24).toString("base64url"); // 32 chars
}
