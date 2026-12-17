import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { db } from "@/lib/db/client";
import { sessions, users, userSettings } from "@/lib/db/schema";
import { normalizeLocale } from "@/lib/i18n/config";
import { cookieSecure, env } from "@/lib/env";
import { uuidv7 } from "@/lib/services/ids";
import type { PublicUser } from "@/lib/services/users";

export const SESSION_COOKIE = "daymark_session";
const DAY_MS = 86_400_000;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: string, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const ttl = env().SESSION_TTL_DAYS * DAY_MS;
  const expiresAt = new Date(Date.now() + ttl);
  await db.insert(sessions).values({ id: uuidv7(), userId, tokenHash: sha256(token), expiresAt, userAgent: userAgent?.slice(0, 300) ?? null });
  // Housekeeping: expired sessions are useless; drop them for everyone at sign-in time.
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** Resolve the session cookie to a user; slides expiry at most once a day. */
export async function userFromSessionCookie(): Promise<(PublicUser & { sessionId: string }) | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  await io(); // request-time value below (Cache Components)
  const now = new Date();
  const [row] = await db
    .select({ s: sessions, u: users, locale: userSettings.locale })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(userSettings, eq(userSettings.userId, users.id))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, now)));
  if (!row) return null;
  if (now.getTime() - row.s.lastSeenAt.getTime() > DAY_MS) {
    await db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt: new Date(now.getTime() + env().SESSION_TTL_DAYS * DAY_MS) })
      .where(eq(sessions.id, row.s.id));
  }
  return { id: row.u.id, email: row.u.email, displayName: row.u.displayName, timezone: row.u.timezone, isDemo: row.u.isDemo, locale: normalizeLocale(row.locale), sessionId: row.s.id };
}

export async function destroyCurrentSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

export async function listSessions(userId: string) {
  return db.select({ id: sessions.id, userAgent: sessions.userAgent, lastSeenAt: sessions.lastSeenAt, createdAt: sessions.createdAt }).from(sessions).where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())));
}

export async function revokeSession(userId: string, sessionId: string) {
  await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)));
}
