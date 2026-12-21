/**
 * Garmin Connect through the private `garmin` bridge service (see garmin/app.py):
 * unofficial python-garminconnect, one Garmin account.
 */
import type { ISODate } from "@/lib/domain/dates";
import { env } from "@/lib/env";
import { WearableError, type WearableDay } from "./wearables-types";

export function garminConfigured() {
  const e = env();
  return !!(e.GARMIN_SYNC_TOKEN && e.GARMIN_DAYMARK_EMAIL);
}

interface BridgeDay {
  date: ISODate;
  steps: number | null;
  sleepSeconds: number | null;
  /** When the watch last uploaded to Garmin Connect (ISO, UTC); null if unknown. */
  lastSync?: string | null;
}

async function fetchDay(date: ISODate): Promise<BridgeDay> {
  const e = env();
  let res: Response;
  try {
    res = await fetch(`${e.GARMIN_SERVICE_URL}/daily?date=${date}`, {
      headers: { authorization: `Bearer ${e.GARMIN_SYNC_TOKEN}` },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new WearableError("garmin", "unreachable");
  }
  if (res.status === 429) throw new WearableError("garmin", "rate_limited");
  if (res.status === 502) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new WearableError("garmin", body?.error === "auth" ? "auth" : "unreachable");
  }
  if (!res.ok) throw new WearableError("garmin", "unreachable");
  return (await res.json()) as BridgeDay;
}

export async function fetchGarminDays(dates: ISODate[]): Promise<{ days: Map<ISODate, WearableDay>; lastSync: string | null }> {
  // Sequential on purpose: gentle on Garmin, and the bridge serialises calls anyway.
  const days = new Map<ISODate, WearableDay>();
  let lastSync: string | null = null;
  for (const date of dates) {
    const d = await fetchDay(date);
    days.set(date, { steps: d.steps, sleepSeconds: d.sleepSeconds });
    if (d.lastSync && (!lastSync || d.lastSync > lastSync)) lastSync = d.lastSync;
  }
  return { days, lastSync };
}
