/**
 * Garmin Connect sync: steps and sleep from the private `garmin` bridge service
 * (see garmin/app.py) become ordinary "set" entries on the matching habits.
 * One Garmin account, bound to one Daymark login (GARMIN_DAYMARK_EMAIL).
 */
import { and, eq, inArray } from "drizzle-orm";
import { env } from "@/lib/env";
import { addDays, type ISODate } from "@/lib/domain/dates";
import { habitAt, isLive } from "@/lib/domain/scoring";
import type { Habit, ProgressEntry } from "@/lib/domain/types";
import { dailyProgress } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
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
function metricOf(h: Habit): "steps" | "sleep" | null {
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
