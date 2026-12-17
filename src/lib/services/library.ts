import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { ISODate } from "@/lib/domain/dates";
import { habitAt, isLive } from "@/lib/domain/scoring";
import type { Book } from "@/lib/domain/types";
import { books, habits, readingSessions } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import type { BookInput, BookUpdate } from "@/lib/validation/book";
import { loadHabits, NotFoundError } from "./habits";
import { uuidv7 } from "./ids";
import { recordEntries, toBook } from "./tracking";

export interface ReadingSession {
  id: string;
  localDate: ISODate;
  pagesRead: number;
  fromPage: number | null;
  toPage: number | null;
}

export interface BookDetail extends Book {
  authors: string[];
  source: string;
  linkedHabit: { id: string; name: string } | null;
  sessions: ReadingSession[];
}

export interface LibraryStats {
  year: number;
  booksCompleted: number;
  completedThisYear: number;
  pagesThisYear: number;
  reading: number;
}

export async function listBooks(db: DB, userId: string): Promise<Book[]> {
  const rows = await db.select().from(books).where(eq(books.userId, userId)).orderBy(desc(books.updatedAt));
  return rows.map(toBook);
}

async function ownedBook(db: DB, userId: string, bookId: string) {
  const [b] = await db.select().from(books).where(and(eq(books.id, bookId), eq(books.userId, userId)));
  if (!b) throw new NotFoundError("book");
  return b;
}

export async function getBook(db: DB, userId: string, bookId: string): Promise<BookDetail> {
  const b = await ownedBook(db, userId, bookId);
  const [sessions, [linked]] = await Promise.all([
    db
      .select({ id: readingSessions.id, localDate: readingSessions.localDate, pagesRead: readingSessions.pagesRead, fromPage: readingSessions.fromPage, toPage: readingSessions.toPage })
      .from(readingSessions)
      .where(eq(readingSessions.bookId, bookId))
      .orderBy(desc(readingSessions.localDate), desc(readingSessions.createdAt))
      .limit(60),
    db
      .select({ id: habits.id, name: habits.name })
      .from(habits)
      .where(and(eq(habits.userId, userId), eq(habits.linkedBookId, bookId), isNull(habits.deletedAt)))
      .limit(1),
  ]);
  return { ...toBook(b), authors: b.authors, source: b.source, linkedHabit: linked ?? null, sessions };
}

export async function createBook(db: DB, userId: string, input: BookInput, today: ISODate): Promise<string> {
  const id = uuidv7();
  const completed = input.status === "completed";
  await db.insert(books).values({
    id,
    userId,
    title: input.title,
    authors: input.authors,
    isbn13: input.isbn13 ?? null,
    coverUrl: input.coverUrl ?? null,
    totalPages: input.totalPages ?? null,
    currentPage: completed && input.totalPages ? input.totalPages : 0,
    status: input.status,
    startedOn: input.status === "reading" || completed ? today : null,
    finishedOn: completed ? today : null,
    source: input.source,
    externalId: input.externalId ?? null,
  });
  return id;
}

export async function updateBook(db: DB, userId: string, bookId: string, patch: BookUpdate, today: ISODate) {
  const b = await ownedBook(db, userId, bookId);
  const status = patch.status ?? b.status;
  const totalPages = patch.totalPages === undefined ? b.totalPages : patch.totalPages;
  const set: Partial<typeof books.$inferInsert> = { updatedAt: new Date() };
  if (patch.title !== undefined) set.title = patch.title;
  if (patch.authors !== undefined) set.authors = patch.authors;
  if (patch.totalPages !== undefined) {
    set.totalPages = totalPages;
    if (totalPages != null && b.currentPage > totalPages) set.currentPage = totalPages;
  }
  if (patch.rating !== undefined) set.rating = patch.rating;
  if (patch.review !== undefined) set.review = patch.review || null;
  if (patch.notes !== undefined) set.notes = patch.notes || null;
  if (patch.status !== undefined && patch.status !== b.status) {
    set.status = status;
    if (status === "reading") {
      set.startedOn = b.startedOn ?? today;
      set.finishedOn = null;
    }
    if (status === "completed") {
      set.startedOn = b.startedOn ?? today;
      set.finishedOn = b.finishedOn ?? today;
      if (totalPages) set.currentPage = totalPages;
    }
    if (status === "to_read") set.finishedOn = null;
  }
  await db.update(books).set(set).where(eq(books.id, bookId));
}

/**
 * Move the bookmark to `toPage`. When a live Reading habit is linked to the
 * book, the delta is logged on that habit for `date` (so the habit, streaks
 * and the book stay in step); otherwise the book and a reading session are
 * updated directly.
 */
export async function logPages(db: DB, user: { id: string; timezone: string }, bookId: string, toPage: number, date: ISODate, today: ISODate) {
  const b = await ownedBook(db, user.id, bookId);
  const target = Math.max(0, Math.min(Math.round(toPage), b.totalPages ?? Number.MAX_SAFE_INTEGER));
  const delta = target - b.currentPage;
  if (delta === 0) return;
  if (b.status === "to_read" || b.status === "abandoned") await updateBook(db, user.id, bookId, { status: "reading" }, today);

  const linked = (await loadHabits(db, user.id)).find((h) => h.linkedBookId === bookId && isLive(h, date) && habitAt(h, date).visual === "book");
  if (linked) {
    const res = await recordEntries(
      db,
      user,
      [{ id: crypto.randomUUID(), habitId: linked.id, localDate: date, occurredAt: new Date().toISOString(), kind: "add", value: delta }],
      { today, source: "library" },
    );
    if (res.rejected.length) throw new Error(`pages_rejected:${res.rejected[0].reason}`);
    return;
  }
  const done = b.totalPages != null && target >= b.totalPages;
  await db.transaction(async (tx) => {
    await tx.insert(readingSessions).values({ id: uuidv7(), userId: user.id, bookId, localDate: date, pagesRead: delta, fromPage: b.currentPage, toPage: target });
    await tx
      .update(books)
      .set({
        currentPage: target,
        status: done ? "completed" : "reading",
        startedOn: b.startedOn ?? date,
        finishedOn: done ? (b.finishedOn ?? date) : null,
        updatedAt: new Date(),
      })
      .where(eq(books.id, bookId));
  });
}

export async function deleteBook(db: DB, userId: string, bookId: string) {
  await ownedBook(db, userId, bookId);
  await db.delete(books).where(and(eq(books.id, bookId), eq(books.userId, userId)));
}

export async function libraryStats(db: DB, userId: string, today: ISODate): Promise<LibraryStats> {
  const yearStart = `${today.slice(0, 4)}-01-01`;
  const [[counts], [pages]] = await Promise.all([
    db
      .select({
        completed: sql<number>`count(*) filter (where ${books.status} = 'completed')`.mapWith(Number),
        completedThisYear: sql<number>`count(*) filter (where ${books.status} = 'completed' and ${books.finishedOn} >= ${yearStart})`.mapWith(Number),
        reading: sql<number>`count(*) filter (where ${books.status} = 'reading')`.mapWith(Number),
      })
      .from(books)
      .where(eq(books.userId, userId)),
    db
      .select({ pages: sql<number>`coalesce(sum(${readingSessions.pagesRead}), 0)`.mapWith(Number) })
      .from(readingSessions)
      .where(and(eq(readingSessions.userId, userId), gte(readingSessions.localDate, yearStart))),
  ]);
  return { year: Number(today.slice(0, 4)), booksCompleted: counts.completed, completedThisYear: counts.completedThisYear, pagesThisYear: pages.pages, reading: counts.reading };
}

