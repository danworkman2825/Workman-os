import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CopyLink, ConnectForm, LinkForm } from "@/components/calendar/settings-forms";
import { SubmitButton } from "@/components/submit-button";
import { Card, InkCard } from "@/components/ui";
import { calendarEditor } from "@/lib/calendar/access";
import { colorFor, inkOn } from "@/lib/calendar/colors";
import { calendar } from "@/lib/calendar/data";
import { personalCalendars } from "@/lib/calendar/routing";
import { GRANDPARENTS, type CalSource } from "@/lib/calendar/types";
import { store } from "@/lib/store";
import type { Person } from "@/lib/types";
import { refreshCalendarsAction, removeAccountAction, removeSourceAction, resetLinkAction, saveSourceAction, syncNowAction } from "../actions";

function ago(iso: string | null) {
  if (!iso) return "not yet";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} hr ago`;
}

function SourceRow({ s, people, ownerName }: { s: CalSource; people: Person[]; ownerName?: string }) {
  const everyone = [...people.map((p) => ({ id: p.id, initials: p.initials, name: p.displayName })), { id: GRANDPARENTS, initials: "GP", name: "Grandparents" }];
  return (
    <form action={saveSourceAction} className="flex flex-col gap-3 border-t border-line py-4 first:border-0">
      <input type="hidden" name="id" value={s.id} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[15px] font-extrabold">
            {s.color && <i className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: s.color }} aria-hidden />}
            {s.name}
            {s.isTarget && <span className="rounded-[6px] bg-volt px-1.5 py-0.5 text-[10px] font-black uppercase italic text-onvolt">New events go here</span>}
            {ownerName && <span className="rounded-[6px] border border-line px-1.5 py-0.5 text-[10px] font-black uppercase italic">{ownerName}&apos;s events go here</span>}
          </p>
          <p className="text-xs text-muted">{s.kind === "ics" ? "Read-only link" : "Apple Calendar"} · synced {ago(s.lastSyncedAt)}</p>
          {s.lastError && <p className="mt-1 text-xs font-bold">{s.lastError}</p>}
        </div>
        <label className="flex flex-none items-center gap-2 text-sm font-bold">
          Show <input type="checkbox" name="enabled" defaultChecked={s.enabled} className="h-5 w-5 accent-[#111214]" />
        </label>
      </div>
      <div>
        <p className="eyebrow mb-1.5">Whose calendar</p>
        <div className="flex flex-wrap gap-1.5">
          {everyone.map((p) => (
            <label key={p.id} className="cursor-pointer">
              <input type="checkbox" name="people" value={p.id} defaultChecked={s.people.includes(p.id)} className="peer sr-only" />
              <span className="flex items-center gap-1.5 rounded-btn border border-line py-1 pl-1 pr-2.5 text-xs font-bold peer-checked:border-ink peer-checked:bg-inv peer-checked:text-oninv peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
                <span className="grid h-6 w-6 place-items-center rounded-full text-[10px] font-black italic uppercase" style={{ background: colorFor(p.id, people), color: inkOn(colorFor(p.id, people)) }}>{p.initials}</span>
                {p.name}
              </span>
            </label>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
        {s.kind === "caldav" && (
          <label className="flex items-center gap-2"><input type="checkbox" name="target" defaultChecked={s.isTarget} className="h-4 w-4 accent-[#111214]" /> New events go here</label>
        )}
        <label className="flex items-center gap-2"><input type="checkbox" name="inFeed" defaultChecked={s.inFeed} className="h-4 w-4 accent-[#111214]" /> Share with grandparents</label>
        <span className="ml-auto flex gap-2">
          {s.kind === "ics" && (
            <button formAction={removeSourceAction.bind(null, s.id)} className="rounded-btn px-3 py-2 text-xs font-bold uppercase text-muted">Remove</button>
          )}
          <SubmitButton pending="Saving…" className="rounded-btn border border-ink px-4 py-2 text-xs font-black uppercase italic">Save</SubmitButton>
        </span>
      </div>
    </form>
  );
}

export default async function CalendarSettings({ searchParams }: PageProps<"/calendar/settings">) {
  const editor = await calendarEditor();
  if (!editor) redirect("/calendar");
  const sp = await searchParams;
  const [people, accounts, sources, feed, sitter] = await Promise.all([
    store.people(), calendar.accounts(), calendar.sources(), calendar.link("feed"), calendar.link("sitter"),
  ]);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "workman-os.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const feedHttps = `${proto}://${host}/api/calendar/feed/${feed}.ics`;
  const feedWebcal = feedHttps.replace(/^https?:/, "webcal:");
  const sitterUrl = `${proto}://${host}/sitter/${sitter}`;
  const links = sources.filter((s) => s.kind === "ics");
  const owners = new Map([...personalCalendars(sources, people)].map(([pid, s]) => [s.id, people.find((p) => p.id === pid)?.displayName ?? ""]));

  return (
    <main className="mx-auto flex min-h-dvh max-w-[760px] flex-col gap-4 px-5 pb-14 pt-[max(22px,env(safe-area-inset-top))]">
      <Link href="/calendar" className="eyebrow">← Calendar</Link>
      <h1 className="display text-[38px]">Calendar settings</h1>
      {sp.connected && <p className="rounded-btn bg-volt px-4 py-3 text-sm font-black uppercase italic text-onvolt">Apple Calendar connected. Your events are syncing.</p>}

      {/* Apple accounts */}
      {accounts.map((a) => {
        const mine = sources.filter((s) => s.accountId === a.id);
        return (
          <Card key={a.id} className="px-[18px] py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">Apple Calendar</p>
                <p className="display mt-1 text-[22px]">{a.label}</p>
                <p className="text-xs text-muted">{a.username}</p>
                {a.lastError && <p className="mt-1 text-sm font-bold">{a.lastError}</p>}
              </div>
              <div className="flex gap-2">
                <form action={syncNowAction}><SubmitButton pending="Syncing…" className="rounded-btn bg-inv px-3 py-2 text-xs font-bold uppercase text-oninv">Sync now</SubmitButton></form>
                <form action={refreshCalendarsAction.bind(null, a.id)}><SubmitButton pending="Looking…" className="rounded-btn border border-line px-3 py-2 text-xs font-bold uppercase">Find new calendars</SubmitButton></form>
              </div>
            </div>
            <div className="mt-2">{mine.map((s) => <SourceRow key={s.id} s={s} people={people} ownerName={owners.get(s.id)} />)}</div>
            <form action={removeAccountAction.bind(null, a.id)} className="border-t border-line pt-3">
              <SubmitButton pending="Disconnecting…" className="text-xs font-bold uppercase text-muted">Disconnect this Apple ID</SubmitButton>
            </form>
          </Card>
        );
      })}

      <InkCard className="p-5 md:p-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6D7D9]">{accounts.length ? "Add another Apple ID" : "Two-way sync with Apple Calendar"}</p>
        <p className="display mt-2 text-[26px]">{accounts.length ? "Mom's calendars too" : "Connect Apple Calendar"}</p>
        <ol className="mt-3 flex flex-col gap-2 text-sm text-[#D6D7D9]">
          <li><b className="text-white">1.</b> In Apple Calendar, make a calendar called <b className="text-white">Workman Family</b> and share it with Mom, Leo and the grandparents. Everything added in Workman lands there, on every iPhone.</li>
          <li><b className="text-white">2.</b> Go to <a href="https://account.apple.com/account/manage" className="font-bold text-volt underline">account.apple.com</a>, then Sign-In and Security, then App-Specific Passwords. Make one called Workman.</li>
          <li><b className="text-white">3.</b> Paste it below with your Apple ID email. Workman then shows your calendars and keeps them in sync both ways.</li>
        </ol>
        <div className="mt-4 rounded-card bg-card p-4 text-ink">
          <ConnectForm devServer={process.env.NODE_ENV !== "production"} />
        </div>
      </InkCard>

      {/* Feed */}
      <Card className="px-[18px] py-4">
        <p className="eyebrow">Family calendar on any phone</p>
        <p className="mt-1 text-[15px] font-bold">Subscribe to the Workman calendar in Apple Calendar. Read-only, refreshes on its own.</p>
        <p className="mt-1 text-sm text-muted">Good for Leo, the grandparents, or anyone who isn&apos;t on the shared iCloud calendar. It includes Workman events and any calendar marked &quot;Share with grandparents&quot;.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={feedWebcal} className="rounded-btn bg-volt px-4 py-3 text-sm font-black uppercase italic text-onvolt">Subscribe on this iPhone</a>
          <CopyLink url={feedHttps} />
          <form action={resetLinkAction.bind(null, "feed")}><SubmitButton pending="…" className="rounded-btn px-3 py-3 text-xs font-bold uppercase text-muted">New link</SubmitButton></form>
        </div>
      </Card>

      {/* Sitter */}
      <Card className="px-[18px] py-4">
        <p className="eyebrow">Sitter page</p>
        <p className="mt-1 text-[15px] font-bold">One link for the grandparents: today&apos;s schedule and every kid&apos;s routine.</p>
        <p className="mt-1 text-sm text-muted">No sign-in. First names only. Text it to them before they come over, or make a new link to shut the old one off.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={sitterUrl} className="rounded-btn border border-ink px-4 py-3 text-sm font-black uppercase italic">Open sitter page</a>
          <CopyLink url={sitterUrl} />
          <form action={resetLinkAction.bind(null, "sitter")}><SubmitButton pending="…" className="rounded-btn px-3 py-3 text-xs font-bold uppercase text-muted">New link</SubmitButton></form>
        </div>
      </Card>

      {/* Read-only links */}
      <Card className="px-[18px] py-4">
        <p className="eyebrow">Read-only calendar links</p>
        <p className="mt-1 text-sm text-muted">School, team or league calendars, or a Public Calendar link from Apple Calendar (tap the share icon next to a calendar, turn on Public Calendar, copy the link).</p>
        <div className="mt-2">{links.map((s) => <SourceRow key={s.id} s={s} people={people} />)}</div>
        <div className="mt-3"><LinkForm people={people.map((p) => ({ id: p.id, name: p.displayName }))} /></div>
      </Card>
    </main>
  );
}
