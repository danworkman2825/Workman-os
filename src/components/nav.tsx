"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * App-wide nav. Each feature adds ONE line here when its route ships.
 * Hidden on the PIN pad and the sign-in page.
 */
export const NAV: { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/gigs", label: "Gigs" },
  { href: "/mvscl", label: "MVSCL" },
  { href: "/calendar", label: "Calendar" },
  { href: "/training", label: "Train" },
  { href: "/gym", label: "Gym" },
  // { href: "/agent", label: "Ask" },           // family AI agent thread
  { href: "/parents", label: "Parents" },
];

export function Nav() {
  const path = usePathname();
  if (path.startsWith("/login") || path.startsWith("/who/") || path.startsWith("/sitter/")) return null;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:static md:mx-auto md:mt-2 md:max-w-[1240px] md:border-0 md:bg-transparent md:px-8 md:pb-0"
    >
      <ul className="flex overflow-x-auto [scrollbar-width:none] md:justify-start md:gap-2">
        {NAV.map((n) => (
          <li key={n.href} className="min-w-[62px] flex-1 md:min-w-0 md:flex-none">
            <Link
              href={n.href}
              aria-current={active(n.href) ? "page" : undefined}
              className={`flex h-14 items-center justify-center text-[11px] font-extrabold uppercase tracking-wide md:h-9 md:text-[12px] md:rounded-btn md:px-3.5 ${
                active(n.href) ? "text-ink md:bg-inv md:text-oninv" : "text-muted"
              }`}
            >
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
