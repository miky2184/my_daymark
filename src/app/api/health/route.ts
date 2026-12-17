import { NextResponse } from "next/server";
import { pingDb } from "@/lib/db/client";

/** Liveness + database readiness, for Docker health checks. No data exposed. */
export async function GET() {
  try {
    await pingDb();
    return NextResponse.json({ status: "ok" }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "degraded", db: "unreachable" }, { status: 503 });
  }
}
