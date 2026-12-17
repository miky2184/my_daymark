import { eq, sql } from "drizzle-orm";
import { hashPassword } from "@/lib/auth/password";
import { users, userSettings } from "@/lib/db/schema";
import { intlTag, normalizeLocale, type Locale } from "@/lib/i18n/config";
import type { DB } from "@/lib/db/types";
import { ensureDefaultCategories } from "./habits";
import { uuidv7 } from "./ids";

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  isDemo: boolean;
  locale: Locale;
}

export async function createUser(db: DB, input: { email: string; password: string; displayName: string; timezone?: string; isDemo?: boolean; locale?: Locale }): Promise<string> {
  if (input.password.length < 10) throw new Error("Password must be at least 10 characters");
  const id = uuidv7();
  const passwordHash = await hashPassword(input.password);
  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id,
      email: input.email.trim().toLowerCase(),
      passwordHash,
      displayName: input.displayName.trim(),
      timezone: input.timezone ?? "Europe/Rome",
      isDemo: input.isDemo ?? false,
    });
    await tx.insert(userSettings).values({ userId: id, locale: intlTag(input.locale ?? "en") });
    await ensureDefaultCategories(tx, id, input.locale ?? "en");
  });
  return id;
}

export async function findUserByEmail(db: DB, email: string) {
  const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`);
  return u;
}

export async function updateProfile(db: DB, userId: string, input: { displayName: string; timezone: string }) {
  await db.update(users).set({ displayName: input.displayName, timezone: input.timezone, updatedAt: new Date() }).where(eq(users.id, userId));
}

export async function setPassword(db: DB, userId: string, password: string) {
  if (password.length < 10) throw new Error("Password must be at least 10 characters");
  await db.update(users).set({ passwordHash: await hashPassword(password), updatedAt: new Date() }).where(eq(users.id, userId));
}

/** Stored as a BCP 47 tag (en-GB, it-IT); read back through normalizeLocale. */
export async function setUserLocale(db: DB, userId: string, locale: Locale) {
  const tag = intlTag(locale);
  await db
    .insert(userSettings)
    .values({ userId, locale: tag })
    .onConflictDoUpdate({ target: userSettings.userId, set: { locale: tag, updatedAt: new Date() } });
}

export async function getUserLocale(db: DB, userId: string): Promise<Locale> {
  const [row] = await db.select({ locale: userSettings.locale }).from(userSettings).where(eq(userSettings.userId, userId));
  return normalizeLocale(row?.locale);
}
