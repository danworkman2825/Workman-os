/**
 * Someone's own copy of the app: /my/<slug> is the link they open once to put it on their phone, with
 * their name on the icon, and it opens to their page. The link works before signing in, so it only
 * repeats the name in the address and never looks anything up.
 */
export const isSlug = (s: string) => /^[a-z]{1,12}$/.test(s);

export const nameFrom = (slug: string) => slug[0].toUpperCase() + slug.slice(1);

/** Where to go after signing in. Only a person's own page is allowed, so a link can't send anyone elsewhere. */
export function safeNext(v: unknown): string {
  return typeof v === "string" && /^\/me\/[a-z]{1,12}$/.test(v) ? v : "/";
}
