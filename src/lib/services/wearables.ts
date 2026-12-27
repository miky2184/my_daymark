/**
 * Wearable sync: steps and sleep from Garmin (bridge service) and Google Health (Fitbit)
 * become ordinary "set" entries on the habits with the steps-ring and night-sky visuals.
 * Each source belongs to one Daymark login (GARMIN_DAYMARK_EMAIL, GOOGLE_HEALTH_DAYMARK_EMAIL).
 *
 * With both sources the highest value of the day wins: you may wear either device, and
 * adding them would count the same steps twice. When a source fails, values only go up,
 * so a temporary outage never swaps a day back and forth between the two.
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { addDays, minutesIntoDay, todayIn, type ISODate } from "@/lib/domain/dates";
import { habitAt, isLive } from "@/lib/domain/scoring";
import type { Habit, ProgressEntry } from "@/lib/domain/types";
import { dailyProgress, users } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { env } from "@/lib/env";
import { syncAchievements } from "./achievements";
import { loadHabits } from "./habits";
import { uuidv7 } from "./ids";
import { recordEntries, type SyncResult } from "./tracking";
import { upsertGarminWeights, wantsGarminWeight } from "./goals";
import { fetchGarminActivities, fetchGarminDays, fetchGarminWeights, garminConfigured } from "./wearables-garmin";
import { fetchGoogleDays, googleConfigured } from "./wearables-google";
import { WearableError, type WearableDay, type WearableErrorCode, type WearableSource } from "./wearables-types";

export { WearableError, type WearableErrorCode, type WearableSource } from "./wearables-types";

/** Today plus the two days before: catches up a missed sync and late uploads. */
export const WEARABLE_SYNC_DAYS = 3;

type SyncUser = { id: string; email: string; timezone: string; isDemo: boolean };

const same = (a: string | undefined, b: string) => !!a && a.toLowerCase() === b.toLowerCase();

/** The sources bound to this account, in a stable order. */
export function wearableSourcesFor(user: { email: string; isDemo: boolean }): WearableSource[] {
  if (user.isDemo) return [];
  const e = env();
  const out: WearableSource[] = [];
  if (garminConfigured() && same(e.GARMIN_DAYMARK_EMAIL, user.email)) out.push("garmin");
  if (googleConfigured() && same(e.GOOGLE_HEALTH_DAYMARK_EMAIL, user.email)) out.push("google");
  return out;
}

/** Which wearable metric feeds a habit on a given day, if any. */
export function metricOf(h: Habit): "steps" | "sleep" | null {
  if (h.type !== "quantity") return null;
  if (h.visual === "steps_ring") return "steps";
  if (h.visual === "moon_sleep") return "sleep";
  return null;
}

/** Per user and source: last success, and failures since (for the background back-off). */
function sourceState() {
  const g = globalThis as { __daymarkWearables?: Map<string, { at: number; failures: number }> };
  return (g.__daymarkWearables ??= new Map());
}

/** Failures back off: 5 min doubling to 2 h; a login or rate-limit error counts as five. */
function inBackoff(userId: string, source: WearableSource, now: number) {
  const s = sourceState().get(`${userId}:${source}`);
  if (!s?.failures) return false;
  return now - s.at < Math.min(2 * 3600_000, 5 * 60_000 * 2 ** (s.failures - 1));
}

export interface WearableSyncResult extends SyncResult {
  updated: number;
  /** When each source's device last uploaded (ISO, UTC), if known. */
  lastSync: Partial<Record<WearableSource, string | null>>;
  /** Sources that failed while another one answered. */
  failed: { source: WearableSource; code: WearableErrorCode }[];
}

export async function syncWearables(db: DB, user: SyncUser, today: ISODate, opts: { background?: boolean; now?: Date } = {}): Promise<WearableSyncResult> {
  const now = opts.now ?? new Date();
  let sources = wearableSourcesFor(user);
  if (!sources.length) throw new WearableError(null, "disabled");
  if (opts.background) sources = sources.filter((s) => !inBackoff(user.id, s, now.getTime()));
  const empty: WearableSyncResult = { accepted: [], rejected: [], days: [], books: [], updated: 0, lastSync: {}, failed: [] };
  if (!sources.length) return empty;

  const dates = Array.from({ length: WEARABLE_SYNC_DAYS }, (_, i) => addDays(today, -i));
  const habits = (await loadHabits(db, user.id)).filter((h) => h.status === "active");
  const targets = dates.flatMap((date) =>
    habits
      .filter((h) => isLive(h, date))
      .map((h) => ({ habit: h, date, metric: metricOf(habitAt(h, date)) }))
      .filter((x): x is { habit: Habit; date: ISODate; metric: "steps" | "sleep" } => x.metric !== null),
  );
  // Garmin only: habits ticked by an activity (e.g. swimming), and weight goals fed by the scale.
  const garminOn = sources.includes("garmin");
  const activityTargets = garminOn
    ? dates.flatMap((date) => habits.filter((h) => h.wearableActivity && isLive(h, date) && ["boolean", "frequency"].includes(habitAt(h, date).type)).map((habit) => ({ habit, date })))
    : [];
  const wantWeight = garminOn && (await wantsGarminWeight(db, user.id));
  if (!targets.length && !activityTargets.length && !wantWeight) return empty;

  const state = sourceState();
  const ok: { source: WearableSource; days: Map<ISODate, WearableDay>; lastSync: string | null }[] = [];
  const failed: WearableSyncResult["failed"] = [];
  const succeeded = (source: WearableSource) => state.set(`${user.id}:${source}`, { at: now.getTime(), failures: 0 });
  const failure = (source: WearableSource, reason: unknown) => {
    const code: WearableErrorCode = reason instanceof WearableError ? reason.code : "unreachable";
    if (!(reason instanceof WearableError)) console.error(`[wearables] ${source} failed`, reason);
    if (failed.some((f) => f.source === source)) return;
    const prev = state.get(`${user.id}:${source}`);
    state.set(`${user.id}:${source}`, { at: now.getTime(), failures: (prev?.failures ?? 0) + (code === "auth" || code === "rate_limited" ? 5 : 1) });
    failed.push({ source, code });
  };

  if (targets.length) {
    const wanted = [...new Set(targets.map((t) => t.date))];
    const metrics = new Set(targets.map((t) => t.metric));
    const settled = await Promise.allSettled(
      sources.map(async (source) => ({ source, ...(source === "garmin" ? await fetchGarminDays(wanted) : await fetchGoogleDays(wanted, metrics)) })),
    );
    settled.forEach((r, i) => {
      if (r.status === "fulfilled") {
        ok.push(r.value);
        succeeded(sources[i]);
      } else failure(sources[i], r.reason);
    });
  }

  let weights = 0;
  let activities: { date: ISODate; group: string }[] = [];
  let extrasOk = false;
  if ((activityTargets.length || wantWeight) && !failed.some((f) => f.source === "garmin")) {
    try {
      if (wantWeight) weights = await upsertGarminWeights(db, user.id, await fetchGarminWeights(addDays(today, -6), today));
      if (activityTargets.length) activities = await fetchGarminActivities(dates.at(-1)!, today);
      extrasOk = true;
      succeeded("garmin");
    } catch (e) {
      failure("garmin", e);
    }
  }
  if (!ok.length && !extrasOk) throw new WearableError(failed[0]?.source ?? null, failed[0]?.code ?? "unreachable");

  const habitIds = [...new Set([...targets, ...activityTargets].map((t) => t.habit.id))];
  const current = habitIds.length
    ? await db
        .select({ habitId: dailyProgress.habitId, date: dailyProgress.localDate, value: dailyProgress.value })
        .from(dailyProgress)
        .where(and(eq(dailyProgress.userId, user.id), inArray(dailyProgress.habitId, habitIds), inArray(dailyProgress.localDate, dates)))
    : [];
  const valueOf = new Map(current.map((r) => [`${r.habitId}|${r.date}`, Number(r.value)]));

  const occurredAt = now.toISOString();
  const entries: ProgressEntry[] = [];
  for (const { habit, date, metric } of ok.length ? targets : []) {
    const values = ok
      .map(({ days }) => {
        const d = days.get(date);
        if (!d) return null;
        return metric === "steps" ? d.steps : d.sleepSeconds == null ? null : Math.round((d.sleepSeconds / 3600) * 10) / 10;
      })
      .filter((v): v is number => v != null);
    // No data anywhere yet (devices not synced): leave what the user logged by hand.
    if (!values.length) continue;
    const value = Math.max(...values);
    const cur = valueOf.get(`${habit.id}|${date}`);
    if (cur === value) continue;
    if (failed.length && cur != null && value < cur) continue;
    entries.push({ id: uuidv7(), habitId: habit.id, localDate: date, occurredAt, kind: "set", value });
  }
  // An activity ticks the day; never unticks it (a deleted activity leaves the tick to the user).
  const done = new Set(activities.map((a) => `${a.group}|${a.date}`));
  for (const { habit, date } of activityTargets) {
    if (!done.has(`${habit.wearableActivity}|${date}`) || (valueOf.get(`${habit.id}|${date}`) ?? 0) >= 1) continue;
    entries.push({ id: uuidv7(), habitId: habit.id, localDate: date, occurredAt, kind: "check", value: 1 });
  }

  const lastSync = Object.fromEntries(ok.map((r) => [r.source, r.lastSync]));
  if (!entries.length) return { ...empty, updated: weights, lastSync, failed };

  const used = [...new Set([...ok.map((r) => r.source), ...(extrasOk ? (["garmin"] as const) : [])])];
  const result = await recordEntries(db, user, entries, { today, source: used.join("+") });
  return { ...result, updated: result.accepted.length + weights, lastSync, failed };
}

/* ------------------------------------------------------------------ automatic sync */

/** Local night hours with no background sync: devices rarely upload then. */
const NIGHT_FROM = 60;
const NIGHT_TO = 6 * 60;

/** Last sync per user (button, background or pre-reminder), for the freshness check. */
function userState() {
  const g = globalThis as { __daymarkWearableUsers?: Map<string, number> };
  return (g.__daymarkWearableUsers ??= new Map());
}

export function markWearablesSynced(userId: string, at = Date.now()) {
  userState().set(userId, at);
}

export function wearableAutoMinutes() {
  const e = env();
  if (!garminConfigured() && !googleConfigured()) return 0;
  if (!e.WEARABLE_SYNC_MINUTES) return 0;
  return Math.max(15, e.WEARABLE_SYNC_MINUTES);
}

/**
 * Sync unless the last one is younger than `maxAgeMs`; failing sources back off on their own.
 * Never throws: background callers only log.
 */
export async function syncWearablesIfStale(db: DB, user: SyncUser, maxAgeMs: number, now = new Date()) {
  if (!wearableSourcesFor(user).length) return null;
  const last = userState().get(user.id);
  if (last && now.getTime() - last < maxAgeMs) return null;
  markWearablesSynced(user.id, now.getTime());
  const today = todayIn(user.timezone, now);
  try {
    const result = await syncWearables(db, user, today, { background: true, now });
    for (const f of result.failed) console.warn(`[wearables] auto sync: ${f.source} ${f.code}`);
    if (result.updated) {
      console.log(`[wearables] auto sync: ${result.updated} updated`);
      await syncAchievements(db, user, today).catch((e) => console.error("[wearables] achievements failed", e));
    }
    return result;
  } catch (e) {
    console.warn(`[wearables] auto sync failed: ${e instanceof WearableError ? `${e.source} ${e.code}` : (e as Error).message}`);
    return null;
  }
}

/** One background pass (called every minute): each account a source is bound to, outside night hours. */
export async function runWearablesAuto(db: DB, now = new Date()) {
  const minutes = wearableAutoMinutes();
  if (!minutes) return;
  const e = env();
  const emails = [garminConfigured() && e.GARMIN_DAYMARK_EMAIL, googleConfigured() && e.GOOGLE_HEALTH_DAYMARK_EMAIL].filter((x): x is string => !!x).map((x) => x.toLowerCase());
  if (!emails.length) return;
  const people = await db
    .select({ id: users.id, email: users.email, timezone: users.timezone, isDemo: users.isDemo })
    .from(users)
    .where(inArray(sql`lower(${users.email})`, [...new Set(emails)]));
  for (const user of people) {
    const minute = minutesIntoDay(user.timezone, now);
    if (minute >= NIGHT_FROM && minute < NIGHT_TO) continue;
    await syncWearablesIfStale(db, user, minutes * 60_000, now);
  }
}
