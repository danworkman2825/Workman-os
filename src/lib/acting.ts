import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// After a kid enters their PIN on the kitchen iPad we set a short-lived, signed
// "acting as" cookie. Server actions read it before writing on that kid's behalf.
const NAME = "wos-as";
const TTL_MS = 10 * 60 * 1000;
const secret = () => process.env.WOS_SESSION_SECRET ?? "dev-only-secret-change-me";

function sign(v: string) {
  return createHmac("sha256", secret()).update(v).digest("base64url");
}

export async function startActingAs(personId: string) {
  const exp = Date.now() + TTL_MS;
  const v = `${personId}.${exp}`;
  (await cookies()).set(NAME, `${v}.${sign(v)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_MS / 1000,
  });
}

export async function actingAs(): Promise<string | null> {
  const raw = (await cookies()).get(NAME)?.value;
  if (!raw) return null;
  const [id, exp, mac] = raw.split(".");
  if (!id || !exp || !mac) return null;
  const want = Buffer.from(sign(`${id}.${exp}`));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (Number(exp) < Date.now()) return null;
  return id;
}

export async function stopActing() {
  (await cookies()).delete(NAME);
}

/**
 * Who may act right now. Kids' pages have no PIN: any device signed in to the family can open
 * and use them. A parent's own things still need that parent (their phone, or their PIN).
 */
export async function canActFor(personId: string): Promise<boolean> {
  const { store } = await import("./store");
  const person = (await store.people()).find((p) => p.id === personId);
  if (person && person.role !== "parent") return true;
  if ((await actingAs()) === personId) return true;
  const me = await store.me();
  return Boolean(me && (me.id === personId || me.role === "parent"));
}

/** The parent editing: signed in on their phone, or PIN-verified on the kitchen iPad. */
export async function currentParent() {
  const { store } = await import("./store");
  const me = await store.me();
  if (me?.role === "parent") return me;
  // The kitchen account can't write jobs (database rules), so a PIN only unlocks editing in demo mode.
  if (me) return null;
  const who = await actingAs();
  return (await store.people()).find((p) => p.id === who && p.role === "parent") ?? null;
}

/** Whose screen this is: the person signed in on their phone, or the person who entered a PIN on the kitchen iPad. */
export async function viewer() {
  const { store } = await import("./store");
  const me = await store.me();
  if (me) return me;
  const who = await actingAs();
  return (await store.people()).find((p) => p.id === who) ?? null;
}
