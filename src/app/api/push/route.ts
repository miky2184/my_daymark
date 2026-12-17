import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireApiUser, UnauthorizedError } from "@/lib/auth/current-user";
import { rateLimit } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db/client";
import { sameOrigin } from "@/lib/http";
import { getUserLocale } from "@/lib/services/users";
import { pushEnabled, removeSubscription, saveSubscription, sendTest } from "@/lib/services/notifications";

const subscription = z.object({
  endpoint: z.string().url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("subscribe"), subscription }),
  z.object({ action: z.literal("unsubscribe"), endpoint: z.string().url().max(1000) }),
  z.object({ action: z.literal("test") }),
]);

/** Web Push devices: subscribe / unsubscribe this browser, or send a test notification. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  try {
    const user = await requireApiUser();
    if (!pushEnabled()) return NextResponse.json({ error: "disabled" }, { status: 404 });
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const input = parsed.data;
    if (input.action === "subscribe") {
      await saveSubscription(db, user.id, input.subscription, req.headers.get("user-agent")?.slice(0, 300) ?? null);
      return NextResponse.json({ ok: true });
    }
    if (input.action === "unsubscribe") {
      await removeSubscription(db, user.id, input.endpoint);
      return NextResponse.json({ ok: true });
    }
    if (!rateLimit(`push-test:${user.id}`, 5, 60_000).ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    const sent = await sendTest(db, user.id, await getUserLocale(db, user.id));
    return NextResponse.json({ ok: sent > 0, sent });
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    console.error("[push] failed", e);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
