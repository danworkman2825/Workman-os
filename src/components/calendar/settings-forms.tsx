"use client";

import { useActionState, useState } from "react";
import { addLinkAction, connectAppleAction, type FormState } from "@/app/calendar/actions";
import { SubmitButton } from "@/components/submit-button";

const field = "w-full min-w-0 rounded-btn border border-line bg-canvas px-3 py-3 text-[15px] font-semibold";
const volt = "rounded-btn bg-volt px-5 py-3.5 text-sm font-black uppercase italic text-onvolt";

export function ConnectForm({ devServer }: { devServer: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(connectAppleAction, { error: null });
  return (
    <form action={action} className="flex flex-col gap-3">
      <div>
        <label htmlFor="username" className="eyebrow mb-1.5 block">Apple ID email</label>
        <input id="username" name="username" type="email" required autoComplete="username" placeholder="you@icloud.com" className={field} />
      </div>
      <div>
        <label htmlFor="password" className="eyebrow mb-1.5 block">App-specific password</label>
        <input id="password" name="password" type="password" required autoComplete="off" placeholder="abcd-efgh-ijkl-mnop" className={`${field} font-mono tracking-wider`} />
      </div>
      {devServer && <input name="server" placeholder="CalDAV server (testing only)" className={field} />}
      {state.error && <p role="alert" className="rounded-btn border border-ink px-3 py-2.5 text-sm font-bold">{state.error}</p>}
      <SubmitButton pending="Connecting to Apple…" className={volt}>Connect Apple Calendar</SubmitButton>
      <p className="text-xs text-muted">Workman stores the password encrypted and only uses it to read and write your calendars. You can revoke it any time on account.apple.com.</p>
    </form>
  );
}

export function LinkForm({ people }: { people: { id: string; name: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(addLinkAction, { error: null });
  return (
    <form action={action} className="grid grid-cols-1 gap-2 md:grid-cols-[1fr_200px]">
      <input name="url" required placeholder="webcal://p-caldav.icloud.com/published/…" className={field} />
      <input name="name" placeholder="Name, like School calendar" className={field} />
      <select name="people" className={field} aria-label="Whose calendar" defaultValue="">
        <option value="">Whole family</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <SubmitButton pending="Adding…" className="rounded-btn border border-ink px-4 py-3 text-sm font-black uppercase italic">Add link</SubmitButton>
      {state.error && <p role="alert" className="text-sm font-bold md:col-span-2">{state.error}</p>}
    </form>
  );
}

export function CopyLink({ url, label = "Copy link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
      className="rounded-btn border border-line bg-card px-4 py-3 text-sm font-black uppercase italic"
    >
      {copied ? "Copied" : label}
    </button>
  );
}
