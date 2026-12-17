import { and, eq, sql } from "drizzle-orm";
import { ACHIEVEMENTS, evaluateAchievements, type AchievementDef } from "@/lib/domain/achievements";
import type { ISODate } from "@/lib/domain/dates";
import type { DayLogs, Habit } from "@/lib/domain/types";
import { getMessages } from "@/lib/i18n/messages";
import { achievements, books, userAchievements } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { loadHabits } from "./habits";
import { uuidv7 } from "./ids";
import { loadLogs } from "./tracking";

let catalogSynced = false;

/**
 * Mirror the code catalogue into the achievements table (idempotent, once per process).
 * The stored name/description are an English reference for the database only: the UI
 * always renders achievements from the message catalogue by key, in the viewer's language.
 */
export async function ensureCatalog(db: DB) {
  if (catalogSynced) return;
  const items = getMessages("en").achievements.items;
  for (const def of ACHIEVEMENTS) {
    const a = { ...def, ...items[def.key] };
    await db
      .insert(achievements)
      .values({ id: uuidv7(), key: a.key, name: a.name, description: a.description, tier: a.tier, icon: a.icon, rule: { target: a.target } })
      .onConflictDoUpdate({ target: achievements.key, set: { name: a.name, description: a.description, tier: a.tier, icon: a.icon, rule: { target: a.target } } });
  }
  catalogSynced = true;
}

/** key → ISO unlock time */
export async function loadEarned(db: DB, userId: string): Promise<Record<string, string>> {
  const rows = await db
    .select({ key: achievements.key, at: userAchievements.unlockedAt })
    .from(userAchievements)
    .innerJoin(achievements, eq(achievements.id, userAchievements.achievementId))
    .where(eq(userAchievements.userId, userId));
  return Object.fromEntries(rows.map((r) => [r.key, r.at.toISOString()]));
}

export async function countCompletedBooks(db: DB, userId: string) {
  const [r] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(books)
    .where(and(eq(books.userId, userId), eq(books.status, "completed")));
  return r.n;
}

/**
 * Evaluate the catalogue and persist anything newly reached. Returns the new
 * unlocks (for a celebratory toast). Unlocks are permanent.
 */
export async function syncAchievements(
  db: DB,
  user: { id: string; timezone: string },
  today: ISODate,
  preloaded?: { habits: Habit[]; logs: DayLogs },
): Promise<AchievementDef[]> {
  await ensureCatalog(db);
  const habitList = preloaded?.habits ?? (await loadHabits(db, user.id));
  const logs = preloaded?.logs ?? (await loadLogs(db, user, habitList, today));
  const [earned, booksCompleted] = await Promise.all([loadEarned(db, user.id), countCompletedBooks(db, user.id)]);
  const fresh = evaluateAchievements({ habits: habitList, logs, today, booksCompleted }, earned).filter((a) => a.unlocked && !earned[a.def.key]);
  if (!fresh.length) return [];
  const ids = await db.select({ id: achievements.id, key: achievements.key }).from(achievements);
  const idByKey = new Map(ids.map((r) => [r.key, r.id]));
  await db
    .insert(userAchievements)
    .values(fresh.map((a) => ({ userId: user.id, achievementId: idByKey.get(a.def.key)!, context: { value: a.current, on: today } })))
    .onConflictDoNothing();
  return fresh.map((a) => a.def);
}
