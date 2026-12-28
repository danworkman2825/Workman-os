"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { canActFor, currentParent, startActingAs, stopActing, viewer } from "@/lib/acting";
import { notify } from "@/lib/push";
import { hasSupabase, supabaseServer } from "@/lib/supabase";
import { cleanDays, dueOn, isOnceAWeek, PARTS } from "@/lib/jobs";
import { store } from "@/lib/store";
import { family } from "@/lib/family";
import { hatchIfDayDone } from "@/lib/games/hatches";
import { todayISO, weekStartISO } from "@/lib/dates";
import { mvscl, type Checkin, type Rating } from "@/lib/mvscl";
import { dollars, gigPay } from "@/lib/types";
import { MOODS, PILLARS, type Mood, type Part, type Pillar } from "@/lib/types";

async function requireActing(personId: string) {
  if (!(await canActFor(personId))) throw new Error("Enter your PIN first.");
  const me = await store.me();
  // On the kitchen iPad nobody is signed in as themselves, so the page's owner did it.
  // A PIN entered earlier for someone else doesn't count.
  return me?.id ?? personId;
}

export async function enterPin(personId: string, slug: string, pin: string, next?: string) {
  const ok = await store.verifyPin(personId, pin);
  if (!ok) return { ok: false as const };
  await startActingAs(personId);
  if (next && next.startsWith("/") && !next.startsWith("//")) redirect(next);
  const person = (await store.people()).find((p) => p.id === personId);
  redirect(person?.role === "parent" ? "/parents" : `/me/${slug}`);
}

export async function toggleDone(responsibilityId: string, done: boolean) {
  const r = (await store.responsibilities()).find((x) => x.id === responsibilityId);
  if (!r) throw new Error("Not found");
  const who = await requireActing(r.personId);
  await store.setDone(r, done, who);
  if (done && !isOnceAWeek(r)) {
    // A little one's last job of the day hatches today's egg. The games must never block a check-off.
    await hatchIfDayDone(r.personId).catch(() => {});
    await tellParentsIfRingClosed(r.personId);
  }
  revalidatePath("/", "layout");
}

async function tellParentsIfRingClosed(personId: string) {
  const [people, resp, doneIds] = await Promise.all([store.people(), store.responsibilities(), store.doneIds()]);
  const daily = resp.filter((x) => x.personId === personId && !isOnceAWeek(x) && dueOn(x, todayISO()));
  if (!daily.length || !daily.every((x) => doneIds.has(x.id))) return;
  const kid = people.find((p) => p.id === personId);
  const parents = people.filter((p) => p.role === "parent").map((p) => p.id);
  if (kid) await notify(parents, { title: `${kid.displayName} closed the ring`, body: "Every job done today. Tell them you noticed.", url: "/" });
}

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  if (!hasSupabase) return { ok: false as const, reason: "demo" };
  const me = await store.me();
  if (!me) return { ok: false as const, reason: "Sign in on your own phone to get notifications." };
  const sb = await supabaseServer();
  const { data: fam } = await sb.rpc("wos_my_family_id");
  const { error } = await sb.from("wos_push_subscriptions").upsert(
    { family_id: fam, person_id: me.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    { onConflict: "endpoint" },
  );
  if (error) return { ok: false as const, reason: "Couldn't save this device." };
  await notify([me.id], { title: "Notifications are on", body: "You'll hear from Workman on this phone.", url: "/" });
  return { ok: true as const };
}

export async function logMood(personId: string, mood: Mood) {
  if (!MOODS.includes(mood)) throw new Error("Bad mood");
  await requireActing(personId);
  await store.setMood(personId, mood);
  revalidatePath("/", "layout");
}

export async function doneForNow() {
  await stopActing();
  redirect("/");
}

export async function setTheme(theme: "light" | "dark") {
  (await cookies()).set("wos-theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}

// Parents' editor: a parent signed in on their phone, or a parent PIN on the kitchen iPad.
async function requireParent() {
  if (!(await currentParent())) throw new Error("Parents only.");
}

export type JobForm = { personId: string; title: string; part: Part; days: number[] | null; pillar?: Pillar; house: boolean };
type Saved = { ok: true } | { ok: false; reason: string };

async function jobChange(work: () => Promise<void>): Promise<Saved> {
  await requireParent();
  try {
    await work();
  } catch (e) {
    console.error("job change failed", e);
    return { ok: false, reason: "That didn't save. Check your connection and try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Add a job, or save changes to one (when `id` is given). */
export async function saveJob(id: string | null, form: JobForm): Promise<Saved> {
  await requireParent();
  const title = String(form.title ?? "").trim().slice(0, 80);
  const kid = (await store.people()).find((p) => p.id === form.personId && p.role !== "parent");
  if (!title) return { ok: false, reason: "Give the job a name." };
  if (!kid) return { ok: false, reason: "Pick who it's for." };
  if (!PARTS.includes(form.part)) return { ok: false, reason: "Pick a time of day." };
  if (form.days && !cleanDays(form.part, form.days)) return { ok: false, reason: "Pick at least one day." };
  const pillar = form.pillar && PILLARS.includes(form.pillar) ? form.pillar : undefined;
  const job = { personId: kid.id, title, part: form.part, days: form.days, house: form.house === true };
  return jobChange(() =>
    id ? store.editResponsibility(id, pillar ? { ...job, pillar } : job) : store.addResponsibility({ ...job, pillar: pillar ?? "character" }),
  );
}

export async function removeJob(id: string) {
  return jobChange(() => store.removeResponsibility(id));
}

export async function restoreJob(id: string) {
  return jobChange(() => store.restoreResponsibility(id));
}

// ---------- Gigs ----------
export async function gigStep(gigId: string, personId: string, step: "claim" | "done" | "release") {
  await requireActing(personId);
  await family.gigStep(gigId, personId, step);
  if (step === "done") {
    const { prizes } = await import("@/lib/prizes");
    const [people, gigs, pts] = await Promise.all([store.people(), family.gigs(), prizes.gigPoints()]);
    const gig = gigs.find((g) => g.id === gigId);
    const kid = people.find((p) => p.id === personId);
    if (gig && kid)
      await notify(people.filter((p) => p.role === "parent").map((p) => p.id), {
        title: `${kid.displayName} finished a gig`,
        body: `${gig.title}, ${gigPay(gig.payCents, pts.get(gig.id))}. Check it and pay it on the Parents page.`,
        url: "/parents#payday",
      });
  }
  revalidatePath("/", "layout");
}

export async function payGig(gigId: string) {
  await requireParent();
  const gig = (await family.gigs()).find((g) => g.id === gigId);
  const { prizes } = await import("@/lib/prizes");
  const { isDemo } = await import("@/lib/store");
  const pts = (await prizes.gigPoints()).get(gigId) ?? 0;
  await family.payGig(gigId);
  if (isDemo && gig?.claimedBy && pts > 0) await prizes.give(gig.claimedBy, pts, gig.title); // the database does this itself
  const paid = [gig && gig.payCents > 0 ? dollars(gig.payCents) : null, pts ? `${pts} points` : null].filter(Boolean).join(" and ");
  if (gig?.claimedBy)
    await notify([gig.claimedBy], { title: "Payday", body: `${gig.title}: ${paid} ${pts && gig.payCents ? "are" : "is"} yours.`, url: "/" });
  revalidatePath("/", "layout");
}

function cents(v: FormDataEntryValue | null) {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
function whole(v: FormDataEntryValue | null) {
  const n = Math.round(Number(String(v ?? "").replace(/[^0-9.-]/g, "")));
  return Number.isFinite(n) ? n : 0;
}
function text(v: FormDataEntryValue | null) {
  const t = String(v ?? "").trim();
  return t.length ? t : null;
}

export async function addGig(form: FormData) {
  await requireParent();
  const title = text(form.get("title"));
  const payCents = cents(form.get("pay"));
  const points = Math.max(0, Math.min(500, Math.round(Number(form.get("points") ?? 0)) || 0));
  const pillar = String(form.get("pillar")) as Pillar;
  if (!title || (payCents <= 0 && points <= 0) || !PILLARS.includes(pillar)) return;
  await family.addGig({
    title,
    payCents,
    pillar,
    forPerson: text(form.get("forPerson")),
    goalId: null,
    dueLabel: text(form.get("due")),
  });
  if (points > 0) {
    const { prizes } = await import("@/lib/prizes");
    const made = (await family.gigs()).filter((g) => g.title === title && g.status === "open").at(-1);
    if (made) await prizes.setGigPoints(made.id, points);
  }
  revalidatePath("/", "layout");
}

export async function removeGig(id: string) {
  await requireParent();
  await family.removeGig(id);
  revalidatePath("/", "layout");
}

// ---------- Goals ----------
/** The shared family goal: X points, filled by everyone's jobs. A new one can start partly full. */
export async function saveGoal(form: FormData) {
  await requireParent();
  const title = text(form.get("title"));
  if (!title) return;
  const pillar = text(form.get("pillar")) as Pillar | null;
  const target = whole(form.get("target"));
  if (target < 1 || target > 100000) return;
  const id = text(form.get("id")) ?? undefined;
  const start = whole(form.get("start"));
  await family.saveGoal({
    id,
    personId: null,
    title,
    detail: text(form.get("detail")),
    targetCents: null,
    targetPoints: target,
    ...(id ? {} : { bonusPoints: Math.max(0, Math.min(start, target)) }),
    pillar: pillar && PILLARS.includes(pillar) ? pillar : null,
  });
  revalidatePath("/", "layout");
}

export async function addToGoal(form: FormData) {
  await requireParent();
  const id = text(form.get("id"));
  const amount = whole(form.get("amount"));
  if (!id || !amount || Math.abs(amount) > 10000) return;
  await family.addToGoal(id, amount);
  revalidatePath("/", "layout");
}

// ---------- Calendar + weekly note ----------
export async function addEvent(form: FormData) {
  await requireParent();
  const title = text(form.get("title"));
  const day = text(form.get("day"));
  const at = text(form.get("time"));
  if (!title || !day || !at) return;
  // Inputs are Mountain time; Denver is UTC-7 in winter, UTC-6 in summer.
  const probe = new Date(`${day}T12:00:00Z`);
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", timeZoneName: "shortOffset" })
    .formatToParts(probe).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") ?? "-7";
  const sign = offset.startsWith("-") ? "-" : "+";
  const hours = offset.replace(/[+-]/, "").padStart(2, "0");
  await family.addEvent({ title, detail: text(form.get("detail")), startsAt: new Date(`${day}T${at}:00${sign}${hours}:00`).toISOString() });
  revalidatePath("/", "layout");
}

export async function removeEvent(id: string) {
  await requireParent();
  await family.removeEvent(id);
  revalidatePath("/", "layout");
}

export async function setWeeklyNote(form: FormData) {
  await requireParent();
  const heading = text(form.get("heading"));
  if (!heading) return;
  await family.setWeeklyNote(weekStartISO(), { heading, body: text(form.get("body")) });
  revalidatePath("/", "layout");
}

// ---------- MVSCL: daily habits, season goals, weekly check-in ----------

async function requireViewer() {
  const v = await viewer();
  if (!v) throw new Error("Enter your PIN first.");
  return v;
}

export async function toggleHabit(habitId: string, done: boolean) {
  const v = await requireViewer();
  if (!(await mvscl.habits(v.id)).some((h) => h.id === habitId)) throw new Error("Not your habit.");
  await mvscl.setHabitDone(habitId, todayISO(), done);
  revalidatePath("/mvscl");
}

export async function addHabit(form: FormData) {
  const v = await requireViewer();
  const title = String(form.get("title") ?? "").trim().slice(0, 80);
  const pillar = String(form.get("pillar") ?? "") as Pillar;
  if (!title || !PILLARS.includes(pillar)) return;
  await mvscl.addHabit({ personId: v.id, pillar, title });
  revalidatePath("/mvscl");
}

export async function removeHabit(id: string) {
  const v = await requireViewer();
  if (!(await mvscl.habits(v.id)).some((h) => h.id === id)) return;
  await mvscl.removeHabit(id);
  revalidatePath("/mvscl");
}

export async function addSeasonGoal(form: FormData) {
  const v = await requireViewer();
  const title = String(form.get("title") ?? "").trim().slice(0, 80);
  const pillar = String(form.get("pillar") ?? "") as Pillar;
  if (!title || !PILLARS.includes(pillar)) return;
  await family.saveGoal({ personId: v.id, title, detail: null, targetCents: null, pillar });
  revalidatePath("/mvscl");
}

export async function saveCheckin(input: {
  ratings: Partial<Record<Pillar, Rating>>;
  notes: { pillar: Pillar; question: string; answer: string; private: boolean }[];
  focusPillar: Pillar | null;
  focusText: string | null;
}) {
  const v = await requireViewer();
  const { canKeepPrivate } = await import("@/lib/mvscl");
  const ratings = Object.fromEntries(
    Object.entries(input.ratings).filter(([p, r]) => PILLARS.includes(p as Pillar) && [1, 2, 3].includes(Number(r))),
  ) as Checkin["ratings"];
  const notes = input.notes
    .filter((n) => PILLARS.includes(n.pillar) && n.answer.trim())
    .map((n) => ({ pillar: n.pillar, question: n.question.slice(0, 200), answer: n.answer.trim().slice(0, 2000), private: canKeepPrivate(v.role) && Boolean(n.private) }));
  await mvscl.saveCheckin({
    personId: v.id,
    weekOf: weekStartISO(),
    ratings,
    notes,
    focusPillar: input.focusPillar && PILLARS.includes(input.focusPillar) ? input.focusPillar : null,
    focusText: input.focusText?.trim().slice(0, 200) || null,
  });
  revalidatePath("/", "layout");
}

export async function startHabits() {
  const v = await requireViewer();
  const { starterHabits } = await import("@/lib/mvscl");
  if ((await mvscl.habits(v.id)).length) return;
  for (const h of starterHabits(v.id, v.role)) await mvscl.addHabit(h);
  revalidatePath("/mvscl");
}
