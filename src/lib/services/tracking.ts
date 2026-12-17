/**
 * Daily tracking: append-only events → per-day aggregate with snapshot.
 * Idempotent (client ids + ON CONFLICT DO NOTHING) so offline retries never
 * duplicate progress. See ARCHITECTURE.md §4.3.
 */
import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { addDays, minutesIntoDay, type ISODate } from "@/lib/domain/dates";
import { foldEntries } from "@/lib/domain/entries";
import { habitAt, habitRatio, habitStreak, isScheduled, versionAt } from "@/lib/domain/scoring";
import type { Book, DayLog, DayLogs, Habit, ProgressEntry } from "@/lib/domain/types";
import { books, dailyProgress, habitStreaks, progressEntries, readingSessions } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { loadHabits } from "./habits";
import { uuidv7 } from "./ids";

/** How far back the UI can edit, and how much history clients receive. */
export const EDIT_WINDOW_DAYS = 400;
export const EVENTS_WINDOW_DAYS = 14;

export class ValidationError extends Error {}

type Row = typeof progressEntries.$inferSelect;

const toEntry = (r: Row): ProgressEntry => ({
  id: r.id,
  habitId: r.habitId,
  localDate: r.localDate,
  occurredAt: r.occurredAt.toISOString(),
  kind: r.kind,
  value: r.value,
  slotKey: r.slotKey,
});

/** Rebuild one habit-day aggregate from its events. Must run inside a transaction. */
export async function recomputeDay(tx: DB, userId: string, habit: Habit, date: ISODate, timezone: string): Promise<DayLog> {
  const rows = await tx
    .select()
    .from(progressEntries)
    .where(and(eq(progressEntries.habitId, habit.id), eq(progressEntries.localDate, date), isNull(progressEntries.deletedAt)));
  const h = habitAt(habit, date);
  const log = foldEntries(h, rows.map(toEntry), (e) => minutesIntoDay(timezone, new Date(e.occurredAt)));
  const version = versionAt(habit, date);
  const ratio = h.type === "frequency" ? (log.value >= 1 ? 1 : 0) : habitRatio(h, log);

  const values = {
    habitId: habit.id,
    localDate: date,
    userId,
    habitVersionId: version?.id ?? null,
    scheduled: isScheduled(habit, date),
    typeSnapshot: h.type,
    targetSnapshot: h.target,
    unitSnapshot: h.unit,
    value: log.value,
    done: log.done,
    state: log.state ?? null,
    ratio,
    completed: ratio >= 1,
    updatedAt: new Date(),
  };
  if (!rows.length) {
    await tx.delete(dailyProgress).where(and(eq(dailyProgress.habitId, habit.id), eq(dailyProgress.localDate, date)));
  } else {
    await tx
      .insert(dailyProgress)
      .values(values)
      .onConflictDoUpdate({ target: [dailyProgress.habitId, dailyProgress.localDate], set: values });
  }
  return log;
}

export async function refreshStreak(tx: DB, habit: Habit, today: ISODate) {
  const rows = await tx.select().from(dailyProgress).where(eq(dailyProgress.habitId, habit.id));
  const logs: DayLogs = {};
  for (const r of rows) logs[r.localDate] = { [habit.id]: { value: r.value, done: r.done, state: r.state ?? undefined, events: [] } };
  const s = habitStreak(habit, logs, today);
  const values = { habitId: habit.id, currentLength: s.current, bestLength: s.best, unit: s.unit, lastViolationDate: s.lastViolation ?? null, computedThrough: today, updatedAt: new Date() };
  await tx.insert(habitStreaks).values(values).onConflictDoUpdate({ target: habitStreaks.habitId, set: values });
}

export interface SyncResult {
  accepted: string[];
  rejected: { id: string; reason: string }[];
  days: { habitId: string; date: ISODate; log: DayLog }[];
  books: Book[];
}

/**
 * Record a batch of events (from the UI or the offline outbox).
 * - ownership and date window are checked per event;
 * - re-sending the same event is a no-op;
 * - affected days are recomputed in the same transaction.
 */
export async function recordEntries(
  db: DB,
  user: { id: string; timezone: string },
  entries: ProgressEntry[],
  opts: { today: ISODate; deviceId?: string; source?: string },
): Promise<SyncResult> {
  const habitList = await loadHabits(db, user.id);
  const byId = new Map(habitList.map((h) => [h.id, h]));
  const minDate = addDays(opts.today, -EDIT_WINDOW_DAYS);
  const maxDate = addDays(opts.today, 1);

  const rejected: SyncResult["rejected"] = [];
  const valid: ProgressEntry[] = [];
  for (const e of entries) {
    const h = byId.get(e.habitId);
    if (!h) rejected.push({ id: e.id, reason: "unknown_habit" });
    else if (e.localDate < minDate || e.localDate > maxDate) rejected.push({ id: e.id, reason: "out_of_window" });
    else if (e.localDate < h.startDate || (h.endDate && e.localDate > h.endDate)) rejected.push({ id: e.id, reason: "habit_not_live" });
    else if (e.kind === "slot" && !h.versions?.some((v) => v.slots?.some((s) => s.key === e.slotKey))) rejected.push({ id: e.id, reason: "unknown_slot" });
    else valid.push(e);
  }

  return db.transaction(async (tx) => {
    // Serialise writers per user so concurrent syncs never compute an aggregate from a partial view.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);
    const inserted = valid.length
      ? await tx
          .insert(progressEntries)
          .values(
            valid.map((e) => ({
              id: e.id,
              userId: user.id,
              habitId: e.habitId,
              localDate: e.localDate,
              occurredAt: new Date(e.occurredAt),
              kind: e.kind,
              value: e.value ?? null,
              slotKey: e.slotKey ?? null,
              source: opts.source ?? "web",
              deviceId: opts.deviceId ?? null,
            })),
          )
          .onConflictDoNothing({ target: progressEntries.id })
          .returning({ id: progressEntries.id })
      : [];
    const insertedIds = new Set(inserted.map((r) => r.id));

    // Previously-synced duplicates are "accepted" only if they belong to this user.
    const dupIds = valid.filter((e) => !insertedIds.has(e.id)).map((e) => e.id);
    const owned = dupIds.length
      ? await tx.select({ id: progressEntries.id }).from(progressEntries).where(and(inArray(progressEntries.id, dupIds), eq(progressEntries.userId, user.id)))
      : [];
    const ownedIds = new Set(owned.map((r) => r.id));
    for (const id of dupIds) if (!ownedIds.has(id)) rejected.push({ id, reason: "conflict" });

    // Reading ↔ library: new page entries move the linked book forward (or back, on undo).
    const touchedBooks = new Set<string>();
    for (const e of valid) {
      if (!insertedIds.has(e.id) || e.kind !== "add") continue;
      const h = byId.get(e.habitId)!;
      if (!h.linkedBookId || habitAt(h, e.localDate).visual !== "book") continue;
      const [b] = await tx.select().from(books).where(and(eq(books.id, h.linkedBookId), eq(books.userId, user.id)));
      // "To read" starts on the first logged pages; an abandoned book stays where it was.
      if (!b || b.status === "abandoned") continue;
      const delta = Math.round(Number(e.value ?? 0));
      const total = b.totalPages ?? Number.MAX_SAFE_INTEGER;
      const next = Math.min(total, Math.max(0, b.currentPage + delta));
      const done = b.totalPages != null && next >= b.totalPages;
      await tx.insert(readingSessions).values({ id: uuidv7(), userId: user.id, bookId: b.id, localDate: e.localDate, pagesRead: next - b.currentPage, fromPage: b.currentPage, toPage: next, progressEntryId: e.id });
      await tx
        .update(books)
        .set({
          currentPage: next,
          status: done ? "completed" : "reading",
          finishedOn: done ? (b.finishedOn ?? e.localDate) : null,
          startedOn: b.startedOn ?? e.localDate,
          updatedAt: new Date(),
        })
        .where(eq(books.id, b.id));
      touchedBooks.add(b.id);
    }

    const pairs = new Map<string, { habit: Habit; date: ISODate }>();
    for (const e of valid) pairs.set(`${e.habitId}|${e.localDate}`, { habit: byId.get(e.habitId)!, date: e.localDate });
    const days: SyncResult["days"] = [];
    for (const { habit, date } of pairs.values()) {
      days.push({ habitId: habit.id, date, log: await recomputeDay(tx, user.id, habit, date, user.timezone) });
    }
    for (const habitId of new Set([...pairs.values()].map((p) => p.habit.id))) await refreshStreak(tx, byId.get(habitId)!, opts.today);

    const bookRows = touchedBooks.size ? await tx.select().from(books).where(inArray(books.id, [...touchedBooks])) : [];
    return {
      accepted: valid.filter((e) => insertedIds.has(e.id) || ownedIds.has(e.id)).map((e) => e.id),
      rejected,
      days,
      books: bookRows.map(toBook),
    };
  });
}

/** Recompute aggregates (after a habit edit changed its parameters from a date). */
export async function recomputeHabitDays(db: DB, user: { id: string; timezone: string }, habitId: string, dates: ISODate[], today: ISODate) {
  const habit = (await loadHabits(db, user.id)).find((h) => h.id === habitId);
  if (!habit) return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);
    for (const d of dates) await recomputeDay(tx, user.id, habit, d, user.timezone);
    await refreshStreak(tx, habit, today);
  });
}

export function toBook(b: typeof books.$inferSelect): Book {
  return {
    id: b.id,
    title: b.title,
    author: b.authors.join(", "),
    totalPages: b.totalPages ?? 0,
    currentPage: b.currentPage,
    status: b.status,
    coverUrl: b.coverUrl,
    startedOn: b.startedOn,
    finishedOn: b.finishedOn,
    rating: b.rating,
    review: b.review,
    notes: b.notes,
    isbn13: b.isbn13,
  };
}

/**
 * Logs for the client: aggregates for the history window, and for the most
 * recent days the folded events too (activity timeline, undo).
 */
export async function loadLogs(db: DB, user: { id: string; timezone: string }, habitList: Habit[], today: ISODate, days = EDIT_WINDOW_DAYS): Promise<DayLogs> {
  const from = addDays(today, -days);
  const logs: DayLogs = {};
  const rows = await db
    .select()
    .from(dailyProgress)
    .where(and(eq(dailyProgress.userId, user.id), gte(dailyProgress.localDate, from), lte(dailyProgress.localDate, addDays(today, 1))));
  for (const r of rows) {
    (logs[r.localDate] ??= {})[r.habitId] = { value: r.value, done: r.done, state: r.state ?? undefined, events: [] };
  }

  const eventsFrom = addDays(today, -EVENTS_WINDOW_DAYS);
  const entryRows = await db
    .select()
    .from(progressEntries)
    .where(and(eq(progressEntries.userId, user.id), gte(progressEntries.localDate, eventsFrom), isNull(progressEntries.deletedAt)))
    .orderBy(asc(progressEntries.occurredAt));
  const byId = new Map(habitList.map((h) => [h.id, h]));
  const groups = new Map<string, ProgressEntry[]>();
  for (const r of entryRows) {
    const k = `${r.habitId}|${r.localDate}`;
    groups.set(k, [...(groups.get(k) ?? []), toEntry(r)]);
  }
  for (const [k, list] of groups) {
    const [habitId, date] = k.split("|");
    const h = byId.get(habitId);
    if (!h) continue;
    (logs[date] ??= {})[habitId] = foldEntries(habitAt(h, date), list, (e) => minutesIntoDay(user.timezone, new Date(e.occurredAt)));
  }
  return logs;
}

/**
 * Rebuild every aggregate and streak for a user from the event log.
 * Used by the demo seed and as a repair tool: daily_progress is always derivable.
 */
export async function rebuildAggregates(db: DB, user: { id: string; timezone: string }, today: ISODate) {
  const habitList = await loadHabits(db, user.id);
  const byId = new Map(habitList.map((h) => [h.id, h]));
  const rows = await db.select().from(progressEntries).where(and(eq(progressEntries.userId, user.id), isNull(progressEntries.deletedAt)));
  const groups = new Map<string, ProgressEntry[]>();
  for (const r of rows) {
    const k = `${r.habitId}|${r.localDate}`;
    const list = groups.get(k);
    if (list) list.push(toEntry(r));
    else groups.set(k, [toEntry(r)]);
  }
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);
    await tx.delete(dailyProgress).where(eq(dailyProgress.userId, user.id));
    const values: (typeof dailyProgress.$inferInsert)[] = [];
    for (const [k, list] of groups) {
      const [habitId, date] = k.split("|");
      const habit = byId.get(habitId);
      if (!habit) continue;
      const h = habitAt(habit, date);
      const log = foldEntries(h, list, () => 0);
      const ratio = h.type === "frequency" ? (log.value >= 1 ? 1 : 0) : habitRatio(h, log);
      values.push({
        habitId, localDate: date, userId: user.id, habitVersionId: versionAt(habit, date)?.id ?? null, scheduled: isScheduled(habit, date),
        typeSnapshot: h.type, targetSnapshot: h.target, unitSnapshot: h.unit, value: log.value, done: log.done, state: log.state ?? null, ratio, completed: ratio >= 1,
      });
    }
    for (let i = 0; i < values.length; i += 500) await tx.insert(dailyProgress).values(values.slice(i, i + 500));
    for (const h of habitList) await refreshStreak(tx, h, today);
  });
  return { days: groups.size };
}
