/**
 * Web Push reminders. Subscriptions are per device; a minute-by-minute loop (see
 * src/instrumentation.ts) sends, in each user's own time zone and language:
 *  - a habit's reminders (fixed times or every N hours), only while it is behind (domain/reminders.ts);
 *  - the evening nudge listing what is still open;
 *  - "your summary is ready" on Monday (week) and on the 1st (month), at 09:00.
 * Before a steps or sleep reminder it syncs Garmin/Google Health (if set up), so the reminder sees fresh data.
 * notification_log makes each of them fire at most once per day, even across restarts.
 */
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { reminderMinutes, reminderNeed, toMinutes, type ReminderNeed } from "@/lib/domain/reminders";
import webpush from "web-push";
import { periodStats } from "@/lib/domain/analytics";
import { minutesIntoDay, todayIn, type ISODate } from "@/lib/domain/dates";
import { habitAt, isScheduled, logFor, scoreSeries, summarizeDay } from "@/lib/domain/scoring";
import { previousPeriod } from "@/lib/domain/summary";
import type { Habit } from "@/lib/domain/types";
import { habits as habitsTable, notificationLog, pushSubscriptions, users, userSettings } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { env } from "@/lib/env";
import { normalizeLocale } from "@/lib/i18n/config";
import { getFormat } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";
import { metricOf, syncWearablesIfStale } from "./wearables";
import { loadHabits } from "./habits";
import { uuidv7 } from "./ids";
import { loadLogs } from "./tracking";

/** A reminder may go out up to this many minutes late (server restart, busy minute), never later. */
const WINDOW_MIN = 30;
const SUMMARY_AT = 9 * 60;

export interface PushPayload {
  title: string;
  body: string;
  /** Page opened on tap. */
  url: string;
  /** Same tag = the new notification replaces the old one. */
  tag: string;
}

let configured: boolean | null = null;

export function pushEnabled() {
  if (configured === null) {
    const e = env();
    configured = !!(e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY);
    if (configured) webpush.setVapidDetails(e.VAPID_SUBJECT, e.VAPID_PUBLIC_KEY!, e.VAPID_PRIVATE_KEY!);
  }
  return configured;
}

export function vapidPublicKey() {
  return pushEnabled() ? env().VAPID_PUBLIC_KEY! : null;
}

export async function saveSubscription(db: DB, userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string | null) {
  const values = { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent };
  // The endpoint identifies the browser: re-subscribing (or another account on it) takes it over.
  await db
    .insert(pushSubscriptions)
    .values({ id: uuidv7(), ...values })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
}

export async function removeSubscription(db: DB, userId: string, endpoint: string) {
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}

/** Send to every device of the user; drops subscriptions the push service says are gone. */
export async function sendToUser(db: DB, userId: string, payload: PushPayload): Promise<number> {
  if (!pushEnabled()) return 0;
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 4 * 3600, urgency: "normal" });
      await db.update(pushSubscriptions).set({ lastSentAt: new Date() }).where(eq(pushSubscriptions.id, s.id));
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
      else console.error("[push] send failed", status ?? (e as Error).message);
    }
  }
  return sent;
}

/** Claim a (user, key, day) slot; false if that notification already went out. */
async function claim(db: DB, userId: string, key: string, date: ISODate) {
  const rows = await db.insert(notificationLog).values({ userId, key, localDate: date }).onConflictDoNothing().returning({ key: notificationLog.key });
  return rows.length > 0;
}

const inWindow = (now: number, at: number) => now >= at && now < at + WINDOW_MIN;

/** One pass over every user with at least one device subscribed. */
export async function runReminders(db: DB, now = new Date()) {
  if (!pushEnabled()) return;
  const people = await db
    .selectDistinct({ id: users.id, email: users.email, isDemo: users.isDemo, timezone: users.timezone, locale: userSettings.locale, evening: userSettings.eveningReminder, summaryPush: userSettings.summaryPush })
    .from(pushSubscriptions)
    .innerJoin(users, eq(users.id, pushSubscriptions.userId))
    .leftJoin(userSettings, eq(userSettings.userId, users.id));

  for (const p of people) {
    try {
      await remindUser(db, p, now);
    } catch (e) {
      console.error("[push] reminders failed for a user", e);
    }
  }
}

async function remindUser(db: DB, p: { id: string; email: string; isDemo: boolean; timezone: string; locale: string | null; evening: string | null; summaryPush: boolean | null }, now: Date) {
  const today = todayIn(p.timezone, now);
  const minute = minutesIntoDay(p.timezone, now);
  const l = normalizeLocale(p.locale);
  const t = getMessages(l).notifications;
  const f = getFormat(l);

  // Cheap check first: most minutes nothing is due and no habit needs loading.
  const timed = await db
    .select({ id: habitsTable.id, reminder: habitsTable.reminder })
    .from(habitsTable)
    .where(and(eq(habitsTable.userId, p.id), isNotNull(habitsTable.reminder), isNull(habitsTable.deletedAt)));
  const dueNow = timed.flatMap((h) => reminderMinutes(h.reminder).filter((at) => inWindow(minute, at)).map((at) => ({ ...h, key: `habit:${h.id}:${at}` })));
  const habitDue = dueNow.length > 0;
  const eveningDue = !!p.evening && inWindow(minute, toMinutes(p.evening));
  const weekDue = p.summaryPush !== false && inWindow(minute, SUMMARY_AT) && new Date(`${today}T12:00:00Z`).getUTCDay() === 1;
  const monthDue = p.summaryPush !== false && inWindow(minute, SUMMARY_AT) && today.endsWith("-01");
  if (!habitDue && !eveningDue && !weekDue && !monthDue) return;

  const habits = (await loadHabits(db, p.id)).filter((h) => h.status === "active");
  // A steps/sleep reminder judges fresh wearable data, not the last sync's.
  const fed = new Set(habits.filter((h) => metricOf(habitAt(h, today))).map((h) => h.id));
  const wearableDue = dueNow.filter((h) => fed.has(h.id));
  if (wearableDue.length) {
    const sent = await db
      .select({ key: notificationLog.key })
      .from(notificationLog)
      .where(and(eq(notificationLog.userId, p.id), eq(notificationLog.localDate, today)));
    const done = new Set(sent.map((r) => r.key));
    if (wearableDue.some((h) => !done.has(h.key))) await syncWearablesIfStale(db, p, 5 * 60_000, now);
  }
  const logs = await loadLogs(db, p, habits, today, monthDue ? 70 : 14);
  const day = summarizeDay(habits, logs, today);
  const open = day.perHabit.filter((x) => x.ratio < 1 && (x.habit.type !== "frequency" || isScheduled(x.habit, today)));

  for (const x of open) {
    const mins = reminderMinutes(x.habit.reminder);
    const index = mins.findIndex((at) => inWindow(minute, at));
    if (index < 0) continue;
    const need = reminderNeed(x.habit, logFor(logs, today, x.habit.id), index, mins.length);
    if (!need) continue;
    if (!(await claim(db, p.id, `habit:${x.habit.id}:${mins[index]}`, today))) continue;
    await sendToUser(db, p.id, { title: x.habit.name, body: habitBody(x.habit, need, t, f, getMessages(l).habitForm.slotGroups), url: `/quick?habit=${x.habit.id}`, tag: `habit-${x.habit.id}` });
  }

  if (eveningDue && open.length && (await claim(db, p.id, "evening", today))) {
    const names = open.slice(0, 4).map((x) => x.habit.name);
    await sendToUser(db, p.id, { title: t.eveningTitle(open.length), body: t.eveningBody(names, open.length - names.length), url: "/quick", tag: "evening" });
  }

  for (const [due, kind] of [[weekDue, "week"], [monthDue, "month"]] as const) {
    if (!due || !(await claim(db, p.id, `summary:${kind}`, today))) continue;
    const range = previousPeriod(kind, today);
    const stats = periodStats(scoreSeries(habits, logs, range.to, range.days));
    const body = stats.average === null ? t.summaryEmpty : t.summaryBody(f.number(stats.average, { style: "percent" }), stats.perfectDays);
    await sendToUser(db, p.id, { title: kind === "week" ? t.weekReady : t.monthReady, body, url: `/summary?period=${kind}&date=${range.from}`, tag: `summary-${kind}` });
  }
}

/** Slot groups are structural keys ("Morning", "Evening", ""); only their labels are translated. */
function groupLabel(key: string, g: ReturnType<typeof getMessages>["habitForm"]["slotGroups"]) {
  return key === "Morning" ? g.morning : key === "Evening" ? g.evening : key ? key : g.anytime;
}

function habitBody(h: Habit, need: ReminderNeed, t: ReturnType<typeof getMessages>["notifications"], f: ReturnType<typeof getFormat>, groups: ReturnType<typeof getMessages>["habitForm"]["slotGroups"]) {
  const progress = (value: number) => `${f.number(value)} / ${f.number(h.target)} ${h.unit}`.trim();
  if (need.kind === "slot") return t.slotBody(need.group ? groupLabel(need.label, groups) : need.label);
  if (need.kind === "pace") return t.paceBody(progress(need.value), `${f.number(need.expected)} ${h.unit}`.trim());
  if (h.type === "quantity" || h.type === "duration" || (h.type === "counter" && !h.slots?.length)) return t.progressBody(progress(need.value));
  if (h.type === "avoidance") return t.avoidanceBody;
  return t.openBody;
}

/** For the "send a test" button. */
export async function sendTest(db: DB, userId: string, locale: string | null) {
  const t = getMessages(normalizeLocale(locale)).notifications;
  return sendToUser(db, userId, { title: t.testTitle, body: t.testBody, url: "/today", tag: "test" });
}

export async function listDevices(db: DB, userId: string) {
  return db.select({ endpoint: pushSubscriptions.endpoint }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
}

export async function getReminderSettings(db: DB, userId: string) {
  const [row] = await db.select({ evening: userSettings.eveningReminder, summaryPush: userSettings.summaryPush }).from(userSettings).where(eq(userSettings.userId, userId));
  return { evening: row?.evening ?? null, summaryPush: row?.summaryPush ?? true };
}

export async function setReminderSettings(db: DB, userId: string, v: { evening: string | null; summaryPush: boolean }) {
  await db
    .insert(userSettings)
    .values({ userId, eveningReminder: v.evening, summaryPush: v.summaryPush })
    .onConflictDoUpdate({ target: userSettings.userId, set: { eveningReminder: v.evening, summaryPush: v.summaryPush, updatedAt: new Date() } });
}
