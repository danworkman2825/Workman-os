import type { Block, Item, Kind, Session } from "./types";

/** Shared by the server, the kids' player and the parents' builder. No server-only code here. */

export type Video = { id: string; title: string | null; start: number | null; end: number | null };
export type Videos = Record<string, Video>;

/** A move is known by its name, so one video follows it into every workout. */
export function moveKey(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "move";
}

/** How many circles to tap: "4 x 20m" is 4, "5 reps" is 5, "5 jumps, 2 times" is 2, "30s" is 1. */
export function setsOf(dose: string): number {
  const n =
    dose.match(/^(\d+)\s*x\s/i)?.[1] ??
    dose.match(/,\s*(\d+) times$/i)?.[1] ??
    dose.match(/^(\d+)\s+(?:times|laps|rounds|races|tries|reps|throws|sets|sprints)\b/i)?.[1];
  const v = Number(n ?? 1);
  return v >= 1 && v <= 10 ? v : 1;
}

/** Seconds of work when the move is timed ("3 x 30s", "10-15s", "2 min"), so the player can count it down. */
export function secondsOf(dose: string): number | null {
  const s = dose.match(/(?:\d+\s*(?:-|to)\s*)?(\d+)\s*(?:s|sec|secs|seconds)\b/i);
  if (s) return clampSecs(Number(s[1]));
  const m = dose.match(/(\d+)\s*(?:min|mins|minutes?)\b/i);
  return m ? clampSecs(Number(m[1]) * 60) : null;
}
const clampSecs = (n: number) => (n >= 3 && n <= 1800 ? n : null);

/** Pull the video id (and start time, if the link has one) out of whatever got pasted. */
export function parseYouTube(raw: string): { id: string; start: number | null } | null {
  const t = raw.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return { id: t, start: null };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com")
    id = u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/]+)/)?.[1] ?? null;
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  return { id, start: parseClock((u.searchParams.get("t") ?? u.searchParams.get("start") ?? "").replace(/s$/, "")) || null };
}

/** "1:05", "65" and "1m5" all mean 65 seconds. Empty or nonsense is null. */
export function parseClock(raw: string): number | null {
  const t = raw.trim();
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+):)?(\d+):(\d{1,2})$/);
  if (m) return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  const h = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(\d+)?$/);
  if (h && t) return Number(h[1] ?? 0) * 3600 + Number(h[2] ?? 0) * 60 + Number(h[3] ?? 0);
  return null;
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export const thumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

/** YouTube's privacy-enhanced player. */
export function embedUrl(v: Pick<Video, "id" | "start" | "end">, autoplay: boolean) {
  const q = new URLSearchParams({ rel: "0", playsinline: "1", enablejsapi: "1", ...(autoplay ? { autoplay: "1" } : {}) });
  if (v.start) q.set("start", String(v.start));
  if (v.end) q.set("end", String(v.end));
  return `https://www.youtube-nocookie.com/embed/${v.id}?${q}`;
}

export const flatItems = (s: Pick<Session, "blocks">): Item[] => s.blocks.flatMap((b) => b.items);

const KINDS: Kind[] = ["warmup", "sprint", "jump", "plyo", "lift", "skill", "core", "mobility", "game", "conditioning"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Never trust what the browser (or a stored row) says a workout is: keep known fields, at sane sizes. */
export function cleanBlocks(raw: unknown): Block[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .map((b): Block => {
      const o = (b ?? {}) as Record<string, unknown>;
      const items = (Array.isArray(o.items) ? o.items : []).slice(0, 40).flatMap((x): Item[] => {
        const i = (x ?? {}) as Record<string, unknown>;
        const name = str(i.name, 120);
        if (!name) return [];
        const rest = Number(i.rest);
        const item: Item = { name, dose: str(i.dose, 80) || "1 time", kind: KINDS.includes(i.kind as Kind) ? (i.kind as Kind) : "skill" };
        const cue = str(i.cue, 240), parent = str(i.parent, 300), test = str(i.test, 40);
        if (cue) item.cue = cue;
        if (rest >= 5 && rest <= 900) item.rest = Math.round(rest);
        if (test) item.test = test;
        if (parent) item.parent = parent;
        return [item];
      });
      const note = str(o.note, 300);
      return { title: str(o.title, 60) || "Workout", ...(note ? { note } : {}), items };
    })
    .filter((b) => b.items.length);
}
