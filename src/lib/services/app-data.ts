import { and, eq, inArray, or } from "drizzle-orm";
import { minutesIntoDay, type ISODate } from "@/lib/domain/dates";
import type { Book, Category, DayLogs, Habit } from "@/lib/domain/types";
import { books } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { countCompletedBooks, loadEarned, syncAchievements } from "./achievements";
import { wearableSourcesFor } from "./wearables";
import type { WearableSource } from "./wearables-types";
import { listCategories, loadHabits } from "./habits";
import { loadLogs, toBook } from "./tracking";
import type { PublicUser } from "./users";

/** Everything the tracking UI needs, serialisable to the client. */
export interface AppData {
  user: { id: string; displayName: string; timezone: string; isDemo: boolean };
  today: ISODate;
  nowMinute: number;
  /** Server time this data was read; lets the client tell fresh data from an offline copy. */
  generatedAt: string;
  habits: Habit[];
  categories: Category[];
  logs: DayLogs;
  books: Book[];
  /** Achievement key → unlock time (permanent). */
  achievements: Record<string, string>;
  booksCompleted: number;
  /** Wearable sources bound to this account (optional: older offline snapshots lack it). */
  wearables?: WearableSource[];
}

export async function loadAppData(db: DB, user: PublicUser, today: ISODate, now = new Date()): Promise<AppData> {
  const [habitList, categoryList] = await Promise.all([loadHabits(db, user.id), listCategories(db, user.id)]);
  const logs = await loadLogs(db, user, habitList, today);
  const linked = habitList.map((h) => h.linkedBookId).filter((x): x is string => !!x);
  const linkable = inArray(books.status, ["reading", "to_read"]);
  const bookRows = await db
    .select()
    .from(books)
    // Books a Reading habit can link to: being read or up next (plus whatever is already linked).
    .where(and(eq(books.userId, user.id), linked.length ? or(linkable, inArray(books.id, linked)) : linkable));
  // Catch up silently on anything reached since the last visit (e.g. a book finished in the library).
  await syncAchievements(db, user, today, { habits: habitList, logs });
  const [earned, booksCompleted] = await Promise.all([loadEarned(db, user.id), countCompletedBooks(db, user.id)]);
  return {
    user: { id: user.id, displayName: user.displayName, timezone: user.timezone, isDemo: user.isDemo },
    today,
    nowMinute: minutesIntoDay(user.timezone, now),
    generatedAt: now.toISOString(),
    habits: habitList,
    categories: categoryList,
    logs,
    books: bookRows.map(toBook),
    achievements: earned,
    booksCompleted,
    wearables: wearableSourcesFor(user),
  };
}
