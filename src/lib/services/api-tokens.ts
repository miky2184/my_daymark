/**
 * Personal API tokens for iOS Shortcuts (and anything that can send an HTTP request).
 * A token can only log progress through POST /api/log: it never reads data or changes
 * settings. Only its sha-256 is stored; the token is shown once, when created.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { apiTokens, users, userSettings } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { normalizeLocale } from "@/lib/i18n/config";
import { uuidv7 } from "./ids";

export const MAX_TOKENS = 10;
const PREFIX = "dmk_";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export class TooManyTokensError extends Error {}

export async function createApiToken(db: DB, userId: string, name: string): Promise<string> {
  const existing = await db.select({ id: apiTokens.id }).from(apiTokens).where(eq(apiTokens.userId, userId));
  if (existing.length >= MAX_TOKENS) throw new TooManyTokensError();
  const token = PREFIX + randomBytes(32).toString("base64url");
  await db.insert(apiTokens).values({ id: uuidv7(), userId, name: name.trim(), tokenHash: sha256(token) });
  return token;
}

export async function listApiTokens(db: DB, userId: string) {
  return db
    .select({ id: apiTokens.id, name: apiTokens.name, createdAt: apiTokens.createdAt, lastUsedAt: apiTokens.lastUsedAt })
    .from(apiTokens)
    .where(eq(apiTokens.userId, userId))
    .orderBy(desc(apiTokens.createdAt));
}

export async function revokeApiToken(db: DB, userId: string, id: string) {
  await db.delete(apiTokens).where(and(eq(apiTokens.userId, userId), eq(apiTokens.id, id)));
}

/** The user behind a bearer token, or null. Marks the token as used. */
export async function userFromApiToken(db: DB, token: string) {
  if (!token.startsWith(PREFIX) || token.length > 100) return null;
  const [row] = await db
    .select({ tokenId: apiTokens.id, id: users.id, timezone: users.timezone, locale: userSettings.locale })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .leftJoin(userSettings, eq(userSettings.userId, users.id))
    .where(eq(apiTokens.tokenHash, sha256(token)));
  if (!row) return null;
  await db.update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, row.tokenId));
  return { id: row.id, timezone: row.timezone, locale: normalizeLocale(row.locale) };
}
