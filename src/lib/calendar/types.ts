/** A single event (or one occurrence of a repeating event) as the screens see it. */
export type CalEvent = {
  id: string;
  title: string;
  notes: string | null;
  location: string | null;
  start: string; // ISO
  end: string | null; // ISO
  allDay: boolean;
  people: string[]; // person ids, or GRANDPARENTS
  sourceId: string | null; // null = Workman-only event
  uid: string | null;
  recurrenceId: string;
  href: string | null;
  etag: string | null;
  recurring: boolean;
  rrule: string | null;
};

export type CalSource = {
  id: string;
  accountId: string | null;
  kind: "caldav" | "ics";
  url: string;
  name: string;
  color: string | null;
  enabled: boolean;
  isTarget: boolean;
  inFeed: boolean;
  people: string[];
  ctag: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
};

export type CalAccount = {
  id: string;
  personId: string | null;
  label: string;
  serverUrl: string;
  username: string;
  status: "ok" | "error";
  lastError: string | null;
};

/** Everything the sync engine needs for one calendar, password still encrypted. */
export type SyncTarget = {
  sourceId: string;
  kind: "caldav" | "ics";
  url: string;
  name: string;
  people: string[];
  ctag: string | null;
  lastSyncedAt: string | null;
  account: AccountSecret | null;
};

export type AccountSecret = {
  accountId: string;
  serverUrl: string;
  username: string;
  secretEnc: string;
  principalUrl: string | null;
  homeUrl: string | null;
};

/** What the sync engine writes for one occurrence. */
export type RemoteRow = {
  uid: string;
  recurrence_id: string;
  title: string;
  detail: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  people: string[];
  href: string | null;
  etag: string | null;
  recurring: boolean;
};

export const GRANDPARENTS = "grandparents";

export type Repeat = "none" | "daily" | "weekdays" | "weekly" | "biweekly" | "monthly";
export const REPEAT_LABEL: Record<Repeat, string> = {
  none: "Never",
  daily: "Every day",
  weekdays: "Every school day",
  weekly: "Every week",
  biweekly: "Every 2 weeks",
  monthly: "Every month",
};
export const REPEAT_RULE: Record<Repeat, string | null> = {
  none: null,
  daily: "FREQ=DAILY",
  weekdays: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR",
  weekly: "FREQ=WEEKLY",
  biweekly: "FREQ=WEEKLY;INTERVAL=2",
  monthly: "FREQ=MONTHLY",
};
export function repeatFromRule(rule: string | null): Repeat {
  if (!rule) return "none";
  const r = rule.toUpperCase();
  for (const [k, v] of Object.entries(REPEAT_RULE)) if (v && r.startsWith(v) && (k !== "weekly" || !r.includes("INTERVAL") && !r.includes("BYDAY"))) return k as Repeat;
  return "none";
}
