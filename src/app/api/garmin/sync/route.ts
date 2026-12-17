import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser, UnauthorizedError } from "@/lib/auth/current-user";
import { rateLimit } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db/client";
import { todayIn } from "@/lib/domain/dates";
import { syncAchievements } from "@/lib/services/achievements";
import { GarminError, syncGarmin } from "@/lib/services/garmin";
import { sameOrigin } from "@/lib/http";

const STATUS: Record<GarminError["code"], number> = { disabled: 404, auth: 502, rate_limited: 429, unreachable: 503 };

/** "Sync" button: pull steps and sleep for the last days from Garmin Connect. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    const user = await requireApiUser();
    // Garmin blocks accounts that log in too often: a handful of syncs per few minutes is plenty.
    const limit = rateLimit(`garmin:${user.id}`, 5, 5 * 60_000);
    if (!limit.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": String(limit.retryAfterSec) } });
    const today = todayIn(user.timezone);
    const result = await syncGarmin(db, user, today);
    const unlocked = result.accepted.length
      ? await syncAchievements(db, user, today).catch((err) => {
          console.error("[garmin] achievements failed", err);
          return [];
        })
      : [];
    return NextResponse.json({ ...result, unlocked: unlocked.map((a) => ({ key: a.key })), serverTime: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    if (e instanceof GarminError) return NextResponse.json({ error: e.code }, { status: STATUS[e.code] });
    console.error("[garmin] sync failed", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
