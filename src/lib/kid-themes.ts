import { colorFor } from "./calendar/colors";

/**
 * A look for each kid's own pages. Keyed by the kid's color rather than by name, so this public
 * file says nothing about who picked what. Anyone not listed keeps the standard look.
 * The palettes live in globals.css (data-kid-theme), the pictures in public/art.
 */
export type KidTheme = "princess" | "dino" | "sports" | "track";

const BY_COLOR: Record<string, KidTheme> = { "#D4A106": "princess", "#0891B2": "dino", "#16A34A": "sports", "#EA580C": "track" };

export function themeFor(slug: string): KidTheme | null {
  return BY_COLOR[colorFor(slug, [{ id: slug, slug }])] ?? null;
}

export const THEME_ART: Record<KidTheme, string> = {
  princess: "/art/castle.svg",
  dino: "/art/dinos.svg",
  sports: "/art/stadium.svg",
  track: "/art/track.svg",
};

/** A kid's own card on a dark screen (Draft day): background and accent. */
export const THEME_CARD: Record<KidTheme | "plain", { bg: string; accent: string }> = {
  plain: { bg: "#112524", accent: "#d4ff3a" },
  princess: { bg: "#54174a", accent: "#ff9fcb" },
  dino: { bg: "#1a4224", accent: "#ff9f45" },
  sports: { bg: "#0f2650", accent: "#ffcb2e" },
  track: { bg: "#2c111b", accent: "#ff7a45" },
};
