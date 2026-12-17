import { NextResponse, type NextRequest } from "next/server";
import { requireApiUser, UnauthorizedError } from "@/lib/auth/current-user";
import { rateLimit } from "@/lib/auth/rate-limit";
import { searchOpenLibrary } from "@/lib/services/book-search";

/**
 * Book search proxy. Only the search text and the UI language leave the server (to Open Library);
 * no account data, cookies or IP of the user's device are forwarded.
 */
export async function GET(req: NextRequest) {
  // Reading the request first also keeps this handler out of build-time prerendering.
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 120) return NextResponse.json({ error: "invalid_query" }, { status: 400 });
  try {
    const user = await requireApiUser();
    const limit = rateLimit(`book-search:${user.id}`, 30, 60_000);
    if (!limit.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": String(limit.retryAfterSec) } });
    const results = await searchOpenLibrary(q, fetch, user.locale);
    return NextResponse.json({ results }, { headers: { "cache-control": "private, max-age=300" } });
  } catch (e) {
    if (e instanceof UnauthorizedError) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    console.error("[book-search] failed", e);
    return NextResponse.json({ error: "search_unavailable" }, { status: 502 });
  }
}
