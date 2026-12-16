import Link from "next/link";
import { Avatar } from "@/components/ui";
import { switchGymPerson } from "./actions";

/** Header + tabs shared by every gym screen. */
export function GymHeader({ active, initials, name, demo, partnerSlug }: { active: "today" | "history" | "plan"; initials: string; name: string; demo: boolean; partnerSlug?: string }) {
  const tab = (key: typeof active, href: string, label: string) => (
    <Link
      href={href}
      aria-current={active === key ? "page" : undefined}
      className={`rounded-btn px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide ${active === key ? "bg-inv text-oninv" : "text-muted"}`}
    >
      {label}
    </Link>
  );
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Link href="/" className="eyebrow">← Home</Link>
        <div className="flex items-center gap-2">
          {demo && partnerSlug && (
            <form action={switchGymPerson.bind(null, partnerSlug)}>
              <button className="rounded-btn border border-line px-2.5 py-1.5 text-[11px] font-bold uppercase text-muted">Switch person</button>
            </form>
          )}
          <span className="text-sm font-bold">{name}</span>
          <Avatar initials={initials} size={32} />
        </div>
      </div>
      <div className="flex items-end justify-between gap-3">
        <h1 className="display text-[40px]">Gym</h1>
        <nav className="flex gap-1 rounded-btn border border-line bg-card p-1" aria-label="Gym">
          {tab("today", "/gym", "Today")}
          {tab("history", "/gym/history", "Log")}
          {tab("plan", "/gym/plan", "Plan")}
        </nav>
      </div>
    </header>
  );
}

export function Chip({ children, volt = false }: { children: React.ReactNode; volt?: boolean }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide ${volt ? "bg-volt text-onvolt" : "border border-line text-muted"}`}>
      {children}
    </span>
  );
}

export function NoGym() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col gap-6 px-6 pt-[max(28px,env(safe-area-inset-top))]">
      <Link href="/" className="eyebrow">← Home</Link>
      <h1 className="display text-[40px]">Gym</h1>
      <p className="text-base font-medium text-muted">Training lives on your own phone. Open Workman on your phone, signed in as yourself.</p>
    </main>
  );
}
