"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * App-wide bottom menu: at most five tabs, chosen per person (see nav-server.tsx),
 * so it never scrolls sideways. Anything else sits under More.
 * Hidden on the PIN pad, sign-in, sitter and OAuth pages.
 */
export type NavIcon = "home" | "cal" | "mvscl" | "gym" | "train" | "gigs" | "jarvis" | "parents" | "prizes" | "read" | "me" | "school" | "more";
export type NavItem = { href: string; label: string; icon: NavIcon; note?: string; badge?: number };

const PATHS: Record<NavIcon, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z" />,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  mvscl: <path d="M4 20V12M9 20V6M14 20V10M19 20V4" />,
  gym: <path d="M2 12h20M5 8v8M19 8v8M8 6v12M16 6v12" />,
  train: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M10 2h4" /></>,
  gigs: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M8 6V4h8v2M3 12h18" /></>,
  jarvis: <path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />,
  parents: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  prizes: <><rect x="3" y="9" width="18" height="12" rx="2" /><path d="M12 9v12M3 13h18M12 9c-2-4-6-4-6-1.5S10 9 12 9zm0 0c2-4 6-4 6-1.5S14 9 12 9z" /></>,
  read: <path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14" />,
  me: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" /></>,
  school: <path d="M2 9l10-5 10 5-10 5zM6 11.5V17c3.5 3 8.5 3 12 0v-5.5M22 9v6" />,
  more: <><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></>,
};

export function Icon({ name, size = 22 }: { name: NavIcon; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

const HIDDEN = ["/draft", "/login", "/who/", "/sitter/", "/oauth/", "/my/"];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return (
    <span className="absolute -top-1 left-[calc(50%+8px)] min-w-[18px] rounded-full bg-volt px-1 text-center text-[10px] font-black leading-[16px] text-onvolt ring-2 ring-card">
      {n > 9 ? "9+" : n}
    </span>
  );
}

function Tab({ icon, label, active, badge }: { icon: NavIcon; label: string; active: boolean; badge?: number }) {
  return (
    <span className={`relative flex h-14 flex-col items-center justify-center gap-[3px] ${active ? "text-ink" : "text-muted"}`}>
      <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? "bg-volt text-onvolt" : ""}`}>
        <Icon name={icon} />
      </span>
      <span className={`text-[10px] uppercase tracking-[0.04em] ${active ? "font-black " : "font-extrabold"}`}>{label}</span>
      <Badge n={badge} />
    </span>
  );
}

export function Nav({ tabs, more = [] }: { tabs: NavItem[]; more?: NavItem[] }) {
  const path = usePathname();
  // The More sheet remembers which screen it was opened on, so it closes by itself when the screen changes.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => {
    const next = typeof v === "function" ? v(open) : v;
    setOpenOn(next ? path : null);
  };
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    sheet.current?.querySelector("a")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (HIDDEN.some((p) => path.startsWith(p))) return null;

  const moreActive = more.some((m) => isActive(path, m.href));
  const moreBadge = more.reduce((n, m) => n + (m.badge ?? 0), 0);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="More">
          <button aria-label="Close" onClick={() => setOpen(false)} className="absolute inset-0 bg-pine/45" />
          <div
            ref={sheet}
            className="absolute inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] mx-auto max-w-[640px] rounded-t-[22px] bg-card px-5 pb-3 pt-3"
          >
            <div className="mx-auto mb-3 h-[5px] w-10 rounded bg-ring" />
            <p className="display mb-1 text-[24px]">More</p>
            <ul>
              {more.map((m) => (
                <li key={m.href}>
                  <Link
                    href={m.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(path, m.href) ? "page" : undefined}
                    className="flex items-center gap-3 border-t border-line py-3 text-[15px] font-extrabold"
                  >
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[10px] bg-soft">
                      <Icon name={m.icon} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      {m.label}
                      {m.note && <span className="block text-xs font-semibold text-muted">{m.note}</span>}
                    </span>
                    {m.badge ? (
                      <span className="rounded-full bg-volt px-2.5 py-0.5 text-xs font-black text-onvolt">{m.badge}</span>
                    ) : (
                      <span className="text-muted" aria-hidden="true">›</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto flex max-w-[640px]">
          {tabs.map((t) => {
            const active = !open && isActive(path, t.href);
            return (
              <li key={t.href} className="flex-1">
                <Link href={t.href} aria-current={active ? "page" : undefined} aria-label={t.badge ? `${t.label}, ${t.badge} new` : undefined}>
                  <Tab icon={t.icon} label={t.label} active={active} badge={t.badge} />
                </Link>
              </li>
            );
          })}
          {more.length > 0 && (
            <li className="flex-1">
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                aria-haspopup="dialog"
                aria-label={moreBadge ? `More, ${moreBadge} waiting` : "More"}
                className="w-full"
              >
                <Tab icon="more" label="More" active={open || moreActive} badge={moreBadge} />
              </button>
            </li>
          )}
        </ul>
      </nav>
    </>
  );
}

/** For someone whose own screen is their menu: one button back to it, and nothing on that screen itself. */
export function BackHome({ href }: { href: string }) {
  const path = usePathname();
  if (path === href || HIDDEN.some((p) => path.startsWith(p))) return null;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <Link href={href} className="mx-auto flex h-14 max-w-[640px] items-center justify-center gap-2 text-[16px] font-extrabold">
        <span className="flex h-8 w-12 items-center justify-center rounded-full bg-volt text-onvolt"><Icon name="home" size={20} /></span>
        My screen
      </Link>
    </nav>
  );
}

/** Same height as the bar, shown for the split second before the person's tabs load. */
export function NavPlaceholder() {
  return <div aria-hidden="true" data-nav-placeholder className="fixed inset-x-0 bottom-0 z-50 h-[calc(56px+env(safe-area-inset-bottom))] border-t border-line bg-card/95" />;
}
