/**
 * Google Health API (Fitbit and Pixel devices): daily steps and sleep, read-only.
 * One Google account, authorised once with scripts/google-health-auth.ts; the refresh token
 * lives in the environment (GOOGLE_HEALTH_REFRESH_TOKEN), access tokens only in memory.
 * Docs: https://developers.google.com/health
 */
import { addDays, type ISODate } from "@/lib/domain/dates";
import { env } from "@/lib/env";
import { WearableError, type WearableDay } from "./wearables-types";

const API = "https://health.googleapis.com/v4/users/me";
const TIMEOUT = 20_000;

export function googleConfigured() {
  const e = env();
  return !!(e.GOOGLE_HEALTH_CLIENT_ID && e.GOOGLE_HEALTH_CLIENT_SECRET && e.GOOGLE_HEALTH_REFRESH_TOKEN && e.GOOGLE_HEALTH_DAYMARK_EMAIL);
}

function tokenCache() {
  const g = globalThis as { __daymarkGoogleToken?: { token: string; expires: number } };
  return g;
}

async function call(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
  } catch {
    throw new WearableError("google", "unreachable");
  }
}

async function accessToken(): Promise<string> {
  const g = tokenCache();
  if (g.__daymarkGoogleToken && g.__daymarkGoogleToken.expires > Date.now() + 60_000) return g.__daymarkGoogleToken.token;
  const e = env();
  const res = await call("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: e.GOOGLE_HEALTH_CLIENT_ID!, client_secret: e.GOOGLE_HEALTH_CLIENT_SECRET!, refresh_token: e.GOOGLE_HEALTH_REFRESH_TOKEN!, grant_type: "refresh_token" }),
  });
  const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number; error?: string } | null;
  // invalid_grant: token revoked or expired (e.g. the Cloud project left "Testing"); invalid_client: wrong id/secret.
  if (res.status === 400 || res.status === 401) throw new WearableError("google", "auth");
  if (!res.ok || !body?.access_token) throw new WearableError("google", res.status === 429 ? "rate_limited" : "unreachable");
  g.__daymarkGoogleToken = { token: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return body.access_token;
}

async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const token = await accessToken();
  const res = await call(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: { authorization: `Bearer ${token}`, accept: "application/json", ...(init?.body ? { "content-type": "application/json" } : {}) },
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.ok) return (await res.json()) as T;
  if (res.status === 401) tokenCache().__daymarkGoogleToken = undefined;
  const err = (await res.json().catch(() => null)) as { error?: { details?: { reason?: string }[] } } | null;
  const reason = err?.error?.details?.find((d) => d.reason)?.reason;
  // Missing scope, revoked access, no Google Health profile: all need the owner to re-authorise.
  if (res.status === 401 || res.status === 403 || reason === "ACCOUNT_NOT_LINKED") throw new WearableError("google", "auth");
  if (res.status === 429) throw new WearableError("google", "rate_limited");
  console.warn(`[wearables] google ${path.split("?")[0]} ${res.status} ${reason ?? ""}`);
  throw new WearableError("google", "unreachable");
}

const civil = (d: ISODate) => {
  const [year, month, day] = d.split("-").map(Number);
  return { date: { year, month, day }, time: { hours: 0, minutes: 0, seconds: 0, nanos: 0 } };
};
const isoOf = (d: { year: number; month: number; day: number }) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` as ISODate;

interface RollUp {
  rollupDataPoints?: { civilStartTime?: { date?: { year: number; month: number; day: number } }; steps?: { countSum?: string | number } }[];
  nextPageToken?: string;
}

/** Daily step totals in civil (local) days; a day without data stays absent. */
async function steps(from: ISODate, to: ISODate): Promise<Map<ISODate, number>> {
  const out = new Map<ISODate, number>();
  let pageToken: string | undefined;
  for (let page = 0; page < 5; page++) {
    const r = await api<RollUp>("/dataTypes/steps/dataPoints:dailyRollUp", {
      method: "POST",
      body: { range: { start: civil(from), end: civil(addDays(to, 1)) }, windowSizeDays: 1, ...(pageToken ? { pageToken } : {}) },
    });
    for (const p of r.rollupDataPoints ?? []) {
      const date = p.civilStartTime?.date;
      if (date && p.steps?.countSum != null) out.set(isoOf(date), Number(p.steps.countSum));
    }
    pageToken = r.nextPageToken || undefined;
    if (!pageToken) break;
  }
  return out;
}

interface SleepPoints {
  dataPoints?: {
    sleep?: {
      interval?: { endTime?: string; endUtcOffset?: string };
      metadata?: { mainSleep?: boolean; main?: boolean };
      summary?: { minutesAsleep?: string | number };
    };
  }[];
  nextPageToken?: string;
}

/** Local wake-up date of a session: end time shifted by its own UTC offset ("7200s"). */
function wakeDate(endTime: string, offset?: string): ISODate {
  const shift = offset ? Number(offset.replace(/s$/, "")) * 1000 : 0;
  return new Date(Date.parse(endTime) + shift).toISOString().slice(0, 10) as ISODate;
}

/** Seconds asleep per wake-up date (the night ending that morning, like Garmin): the main sleep, else the longest. */
async function sleep(from: ISODate, to: ISODate): Promise<Map<ISODate, number>> {
  const best = new Map<ISODate, { main: boolean; minutes: number }>();
  const filter = `sleep.interval.civil_end_time >= "${from}" AND sleep.interval.civil_end_time < "${addDays(to, 1)}"`;
  let pageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    const q = new URLSearchParams({ filter, pageSize: "25", ...(pageToken ? { pageToken } : {}) });
    const r = await api<SleepPoints>(`/dataTypes/sleep/dataPoints:reconcile?${q}`);
    for (const p of r.dataPoints ?? []) {
      const s = p.sleep;
      if (!s?.interval?.endTime || s.summary?.minutesAsleep == null) continue;
      const date = wakeDate(s.interval.endTime, s.interval.endUtcOffset);
      const cur = { main: !!(s.metadata?.mainSleep ?? s.metadata?.main), minutes: Number(s.summary.minutesAsleep) };
      const prev = best.get(date);
      if (!prev || (cur.main && !prev.main) || (cur.main === prev.main && cur.minutes > prev.minutes)) best.set(date, cur);
    }
    pageToken = r.nextPageToken || undefined;
    if (!pageToken) break;
  }
  return new Map([...best].map(([d, v]) => [d, v.minutes * 60]));
}

/** When the tracker last synced; null if unknown or the optional scope was not granted. */
async function lastSync(): Promise<string | null> {
  try {
    const r = await api<{ pairedDevices?: { lastSyncTime?: string }[] }>("/pairedDevices?pageSize=10");
    return (r.pairedDevices ?? []).map((d) => d.lastSyncTime ?? "").sort().at(-1) || null;
  } catch (e) {
    if (e instanceof WearableError && e.code !== "auth") throw e;
    return null;
  }
}

export async function fetchGoogleDays(dates: ISODate[], metrics: Set<"steps" | "sleep">): Promise<{ days: Map<ISODate, WearableDay>; lastSync: string | null }> {
  const sorted = [...dates].sort();
  const from = sorted[0];
  const to = sorted.at(-1)!;
  // Sequential: one token refresh, gentle on the per-user quota.
  const stepMap = metrics.has("steps") ? await steps(from, to) : new Map<ISODate, number>();
  const sleepMap = metrics.has("sleep") ? await sleep(from, to) : new Map<ISODate, number>();
  const sync = await lastSync();
  const days = new Map<ISODate, WearableDay>(dates.map((d) => [d, { steps: stepMap.get(d) ?? null, sleepSeconds: sleepMap.get(d) ?? null }]));
  return { days, lastSync: sync };
}
