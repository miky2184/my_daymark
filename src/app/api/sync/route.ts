import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser, UnauthorizedError } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { todayIn } from "@/lib/domain/dates";
import { syncAchievements } from "@/lib/services/achievements";
import { recordEntries } from "@/lib/services/tracking";
import { syncRequestSchema } from "@/lib/validation/entries";
import { sameOrigin } from "@/lib/http";

/**
 * Batch, idempotent ingestion of progress events (UI + offline outbox).
 * Re-sending the same batch is safe: already-stored ids are acknowledged.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    const user = await requireApiUser();
    const body = await req.json().catch(() => null);
    const parsed = syncRequestSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
    const today = todayIn(user.timezone);
    const result = await recordEntries(db, user, parsed.data.entries, {
      today,
      deviceId: parsed.data.deviceId,
      source: req.headers.get("x-daymark-source") === "outbox" ? "offline" : "web",
    });
    // Achievements never block a sync: a failure here only delays the unlock.
    const unlocked = result.accepted.length
      ? await syncAchievements(db, user, today).catch((err) => {
          console.error("[sync] achievements failed", err);
          return [];
        })
      : [];
    // Keys only: the client names each unlock from its own message catalogue (UI language).
    return NextResponse.json({ ...result, unlocked: unlocked.map((a) => ({ key: a.key })), serverTime: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    console.error("[sync] failed", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
