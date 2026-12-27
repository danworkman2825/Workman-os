import { colorFor } from "./calendar/colors";

/**
 * A look for each kid's own pages. Keyed by the kid's color rather than by name, so this public
 * file says nothing about who picked what. Anyone not listed keeps the standard look.
 * The palettes live in globals.css (data-kid-theme), the pictures in public/art.
 */
export type KidTheme = "princess" | "dino" | "sports";

const BY_COLOR: Record<string, KidTheme> = { "#D4A106": "princess", "#0891B2": "dino", "#16A34A": "sports" };

export function themeFor(slug: string): KidTheme | null {
  return BY_COLOR[colorFor(slug, [{ id: slug, slug }])] ?? null;
}

export const THEME_ART: Record<KidTheme, string> = {
  princess: "/art/castle.svg",
  dino: "/art/dinos.svg",
  sports: "/art/stadium.svg",
};
