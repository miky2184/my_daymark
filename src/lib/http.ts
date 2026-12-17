import type { NextRequest } from "next/server";

/**
 * CSRF defence for mutating Route Handlers (Server Actions get this built in):
 * the browser's Origin must match the host the request was sent to.
 */
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "same-origin";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
