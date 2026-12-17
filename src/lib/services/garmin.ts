/**
 * Garmin Connect sync: steps and sleep from the private `garmin` bridge service
 * (see garmin/app.py) become ordinary "set" entries on the matching habits.
 * One Garmin account, bound to one Daymark login (GARMIN_DAYMARK_EMAIL).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { env } from "@/lib/env";
import { addDays, minutesIntoDay, todayIn, type ISODate } from "@/lib/domain/dates";
import { habitAt, isLive } from "@/lib/domain/scoring";
import type { Habit, ProgressEntry } from "@/lib/domain/types";
import { dailyProgress, users } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { syncAchievements } from "./achievements";
import { loadHabits } from "./habits";
import { uuidv7 } from "./ids";
import { recordEntries, type SyncResult } from "./tracking";

/** Today plus the two days before: catches up a missed sync and late watch uploads. */
export const GARMIN_SYNC_DAYS = 3;

export type GarminErrorCode = "disabled" | "auth" | "rate_limited" | "unreachable";

export class GarminError extends Error {
  constructor(public code: GarminErrorCode) {
    super(`garmin: ${code}`);
  }
}

export function garminEnabledFor(user: { email: string; isDemo: boolean }) {
  const e = env();
  return !!e.GARMIN_SYNC_TOKEN && !!e.GARMIN_DAYMARK_EMAIL && !user.isDemo && user.email.toLowerCase() === e.GARMIN_DAYMARK_EMAIL.toLowerCase();
}

interface GarminDay {
  date: ISODate;
  steps: number | null;
  sleepSeconds: number | null;
  /** When the watch last uploaded to Garmin Connect (ISO, UTC); null if unknown. */
  lastSync?: string | null;
}

async function fetchDay(date: ISODate): Promise<GarminDay> {
  const e = env();
  let res: Response;
  try {
    res = await fetch(`${e.GARMIN_SERVICE_URL}/daily?date=${date}`, {
      headers: { authorization: `Bearer ${e.GARMIN_SYNC_TOKEN}` },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new GarminError("unreachable");
  }
  if (res.status === 429) throw new GarminError("rate_limited");
  if (res.status === 502) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new GarminError(body?.error === "auth" ? "auth" : "unreachable");
  }
  if (!res.ok) throw new GarminError("unreachable");
  return (await res.json()) as GarminDay;
}

/** Which Garmin metric feeds a habit on a given day, if any. */
export function metricOf(h: Habit): "steps" | "sleep" | null {
  if (h.type !== "quantity") return null;
  if (h.visual === "steps_ring") return "steps";
  if (h.visual === "moon_sleep") return "sleep";
  return null;
}

export async function syncGarmin(db: DB, user: { id: string; email: string; timezone: string; isDemo: boolean }, today: ISODate): Promise<SyncResult & { updated: number; lastSync: string | null }> {
  if (!garminEnabledFor(user)) throw new GarminError("disabled");
  const dates = Array.from({ length: GARMIN_SYNC_DAYS }, (_, i) => addDays(today, -i));
  const habits = (await loadHabits(db, user.id)).filter((h) => h.status === "active");

  const targets = dates.flatMap((date) =>
    habits
      .filter((h) => isLive(h, date))
      .map((h) => ({ habit: h, date, metric: metricOf(habitAt(h, date)) }))
      .filter((x): x is { habit: Habit; date: ISODate; metric: "steps" | "sleep" } => x.metric !== null),
  );
  if (!targets.length) return { accepted: [], rejected: [], days: [], books: [], updated: 0, lastSync: null };

  // Sequential on purpose: gentle on Garmin, and the bridge serialises calls anyway.
  const garmin = new Map<ISODate, GarminDay>();
  for (const date of new Set(targets.map((t) => t.date))) garmin.set(date, await fetchDay(date));

  const current = await db
    .select({ habitId: dailyProgress.habitId, date: dailyProgress.localDate, value: dailyProgress.value })
    .from(dailyProgress)
    .where(and(eq(dailyProgress.userId, user.id), inArray(dailyProgress.habitId, [...new Set(targets.map((t) => t.habit.id))]), inArray(dailyProgress.localDate, dates)));
  const valueOf = new Map(current.map((r) => [`${r.habitId}|${r.date}`, Number(r.value)]));

  syncState().set(user.id, { at: Date.now(), failures: 0 });
  const now = new Date().toISOString();
  const entries: ProgressEntry[] = [];
  for (const { habit, date, metric } of targets) {
    const day = garmin.get(date)!;
    const value = metric === "steps" ? day.steps : day.sleepSeconds == null ? null : Math.round((day.sleepSeconds / 3600) * 10) / 10;
    // No data on Garmin yet (e.g. watch not synced): leave what the user logged by hand.
    if (value == null) continue;
    if (valueOf.get(`${habit.id}|${date}`) === value) continue;
    entries.push({ id: uuidv7(), habitId: habit.id, localDate: date, occurredAt: now, kind: "set", value });
  }
  // Shown when nothing changed: "the watch last uploaded at 10:53" explains a stale count.
  const lastSync = [...garmin.values()].map((d) => d.lastSync ?? "").sort().at(-1) || null;
  if (!entries.length) return { accepted: [], rejected: [], days: [], books: [], updated: 0, lastSync };

  const result = await recordEntries(db, user, entries, { today, source: "garmin" });
  return { ...result, updated: result.accepted.length, lastSync };
}

/* ------------------------------------------------------------------ automatic sync */

/** Local night hours with no background sync: the watch rarely uploads then. */
const NIGHT_FROM = 60;
const NIGHT_TO = 6 * 60;

type SyncUser = { id: string; email: string; timezone: string; isDemo: boolean };

/**
 * Last successful sync per user (button, background or pre-reminder) and failures since.
 * On globalThis: the reminder loop and the route handlers may load separate module copies.
 */
function syncState() {
  const g = globalThis as { __daymarkGarminSync?: Map<string, { at: number; failures: number }> };
  return (g.__daymarkGarminSync ??= new Map());
}

export function garminAutoMinutes() {
  const e = env();
  if (!e.GARMIN_SYNC_TOKEN || !e.GARMIN_DAYMARK_EMAIL || !e.GARMIN_AUTO_SYNC_MINUTES) return 0;
  return Math.max(15, e.GARMIN_AUTO_SYNC_MINUTES);
}

/**
 * Sync unless the last one is younger than `maxAgeMs`. Failures back off (5 min, doubling up
 * to 2 h; login and rate-limit errors start at 1 h) so a down or blocking Garmin is not hammered.
 * Never throws: background callers only log.
 */
export async function syncGarminIfStale(db: DB, user: SyncUser, maxAgeMs: number, now = new Date()) {
  if (!garminEnabledFor(user)) return null;
  const state = syncState();
  const last = state.get(user.id);
  const wait = last?.failures ? Math.min(2 * 3600_000, 5 * 60_000 * 2 ** (last.failures - 1)) : maxAgeMs;
  if (last && now.getTime() - last.at < wait) return null;
  const today = todayIn(user.timezone, now);
  try {
    const result = await syncGarmin(db, user, today);
    state.set(user.id, { at: now.getTime(), failures: 0 });
    if (result.updated) {
      console.log(`[garmin] auto sync: ${result.updated} updated`);
      await syncAchievements(db, user, today).catch((e) => console.error("[garmin] achievements failed", e));
    }
    return result;
  } catch (e) {
    const code = e instanceof GarminError ? e.code : "error";
    const failures = (last?.failures ?? 0) + (code === "auth" || code === "rate_limited" ? 5 : 1);
    state.set(user.id, { at: now.getTime(), failures });
    console.warn(`[garmin] auto sync failed: ${code}`);
    return null;
  }
}

/** One background pass (called every minute): the Garmin account's user, outside night hours. */
export async function runGarminAuto(db: DB, now = new Date()) {
  const minutes = garminAutoMinutes();
  if (!minutes) return;
  const [user] = await db
    .select({ id: users.id, email: users.email, timezone: users.timezone, isDemo: users.isDemo })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${env().GARMIN_DAYMARK_EMAIL!})`)
    .limit(1);
  if (!user) return;
  const minute = minutesIntoDay(user.timezone, now);
  if (minute >= NIGHT_FROM && minute < NIGHT_TO) return;
  await syncGarminIfStale(db, user, minutes * 60_000, now);
}
