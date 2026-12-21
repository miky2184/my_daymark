import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser, UnauthorizedError } from "@/lib/auth/current-user";
import { rateLimit } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db/client";
import { todayIn } from "@/lib/domain/dates";
import { syncAchievements } from "@/lib/services/achievements";
import { markWearablesSynced, syncWearables, WearableError } from "@/lib/services/wearables";
import { sameOrigin } from "@/lib/http";

const STATUS: Record<WearableError["code"], number> = { disabled: 404, auth: 502, rate_limited: 429, unreachable: 503 };

/** "Sync" button: pull steps and sleep for the last days from Garmin and/or Google Health. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    const user = await requireApiUser();
    // Garmin blocks accounts that log in too often: a handful of syncs per few minutes is plenty.
    const limit = rateLimit(`wearables:${user.id}`, 5, 5 * 60_000);
    if (!limit.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": String(limit.retryAfterSec) } });
    const today = todayIn(user.timezone);
    const result = await syncWearables(db, user, today);
    markWearablesSynced(user.id);
    const unlocked = result.accepted.length
      ? await syncAchievements(db, user, today).catch((err) => {
          console.error("[wearables] achievements failed", err);
          return [];
        })
      : [];
    return NextResponse.json({ ...result, unlocked: unlocked.map((a) => ({ key: a.key })), serverTime: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (e instanceof WearableError) return NextResponse.json({ error: e.code, source: e.source }, { status: STATUS[e.code] });
    console.error("[wearables] sync failed", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
