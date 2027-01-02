import { themeFor, type KidTheme } from "@/lib/kid-themes";

/** Marks the page with a kid's theme. globals.css recolors everything, menu included, while this is on screen. */
export function KidThemeMark({ slug }: { slug: string }) {
  const theme = themeFor(slug);
  return theme ? <span hidden data-kid-theme={theme} /> : null;
}

/** The mark inside a finished job's box: a crown, a dino footprint, a star or a lightning bolt. Everyone else gets a check. */
export function DoneGlyph({ theme }: { theme: KidTheme | null }) {
  if (theme === "princess")
    return <svg width="18" height="18" viewBox="0 0 18 18"><path fill="currentColor" d="M2 5.4l3.7 3L9 3l3.3 5.4 3.7-3-1.4 7.4H3.4zM3.5 14h11v1.6h-11z" /></svg>;
  if (theme === "dino")
    return <svg width="18" height="18" viewBox="0 0 18 18"><path fill="currentColor" d="M9 16.4c-2.6 0-4.3-1.5-4-3.6.2-1.5 1.3-2.2 1.7-3.5L3.3 6.2c-.8-1.2.7-2.3 1.7-1.3L7.5 7.3 7.9 2.9c.2-1.7 2-1.7 2.2 0l.4 4.4L13 4.9c1-1 2.5.1 1.7 1.3L11.3 9.3c.4 1.3 1.5 2 1.7 3.5.3 2.1-1.4 3.6-4 3.6z" /></svg>;
  if (theme === "sports")
    return <svg width="18" height="18" viewBox="0 0 18 18"><path fill="currentColor" d="M9 1.8l2.2 4.6 5 .7-3.6 3.5.9 5L9 13.2l-4.5 2.4.9-5L1.8 7.1l5-.7z" /></svg>;
  if (theme === "track")
    return <svg width="18" height="18" viewBox="0 0 18 18"><path fill="currentColor" d="M10.8 1.5L3.6 10.2h4.3l-1 6.3 7.5-9.1H9.9z" /></svg>;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16">
      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
