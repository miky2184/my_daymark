import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic gate only (cookie present?). Real authorization happens in the
 * Data Access Layer (requireUser / requireApiUser) on every request.
 */
const PUBLIC = ["/login", "/api/health", "/api/log", "/manifest.webmanifest", "/sw.js", "/offline"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (req.cookies.has("daymark_session")) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" || pathname === "/today" ? "" : `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/|brand/|favicon.ico|.*\\.(?:png|jpg|svg|webp|ico|txt)$).*)"],
};
