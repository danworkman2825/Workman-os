import Link from "next/link";

/** Opens Scout, the family agent. Ink pill so the screen's one volt accent stays on its main button. */
export function ScoutButton({ label = "Ask Scout" }: { label?: string }) {
  return (
    <Link href="/scout" className="flex items-center gap-2 rounded-btn bg-inv px-3.5 py-2.5 text-[12px] font-black uppercase italic text-oninv">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4z" />
      </svg>
      {label}
    </Link>
  );
}
