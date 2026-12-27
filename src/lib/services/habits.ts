/**
 * Habit management. Every query is scoped by userId (never trust ids from
 * the client). Scoring parameters are versioned: a change applies from a
 * chosen date and the past keeps its original target (ADR-003).
 */
import { and, asc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { addDays, type ISODate } from "@/lib/domain/dates";
import type { HabitReminder } from "@/lib/domain/reminders";
import { DEFAULT_CATEGORIES, systemCategoryKey } from "@/lib/domain/templates";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";
import type { BrandColor, Category, Habit, HabitType, HabitVersion, HabitVisual, Slot, WearableActivity } from "@/lib/domain/types";
import type { HabitInput } from "@/lib/validation/habit";
import { categories, dailyProgress, habitPauses, habitSchedules, habits, habitVersions } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { uuidv7 } from "./ids";

/** `entity` lets callers show a translated message; `message` stays a developer-facing English string. */
export class NotFoundError extends Error {
  entity?: "habit" | "category";
  constructor(message?: string, entity?: "habit" | "category") {
    super(message);
    this.entity = entity;
  }
}

/** Only "done / times a week" habits can be ticked by an activity. */
function activityOf(input: HabitInput): WearableActivity | null {
  return input.type === "boolean" || input.type === "frequency" ? (input.wearableActivity ?? null) : null;
}

/** Fixed times sorted, so "the k-th reminder" always means the k-th time of the day. */
function normalizeReminder(r: HabitInput["reminder"]): HabitReminder | null {
  if (!r) return null;
  return r.kind === "times" ? { kind: "times", times: [...r.times].sort() } : r;
}

/* ------------------------------------------------------------------ categories */

/** System categories, named in the account's language (shown translated anyway: see listCategories). */
export async function ensureDefaultCategories(db: DB, userId: string, locale: Locale = "en") {
  const names = getMessages(locale).categories.defaults;
  await db
    .insert(categories)
    .values(DEFAULT_CATEGORIES.map((c, i) => ({ id: uuidv7(), userId, name: names[c.key], color: c.color, icon: c.icon, sortOrder: i, isSystem: true })))
    .onConflictDoNothing();
}

const DEFAULT_NAMES = LOCALES.map((l) => getMessages(l).categories.defaults);

export async function listCategories(db: DB, userId: string): Promise<Category[]> {
  const rows = await db.select().from(categories).where(eq(categories.userId, userId)).orderBy(asc(categories.sortOrder), asc(categories.name));
  return rows.map((r) => {
    const key = r.isSystem ? systemCategoryKey(r.name, DEFAULT_NAMES) : undefined;
    return { id: r.id, name: r.name, color: r.color as BrandColor, icon: r.icon, ...(key ? { key } : {}) };
  });
}

export async function createCategory(db: DB, userId: string, input: { name: string; color: BrandColor; icon: string }) {
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${categories.sortOrder}), 0)` }).from(categories).where(eq(categories.userId, userId));
  const id = uuidv7();
  await db.insert(categories).values({ id, userId, ...input, sortOrder: Number(max) + 1 });
  return id;
}

/* ------------------------------------------------------------------ read */

/** All non-deleted habits with version history and pauses, in display order. */
export async function loadHabits(db: DB, userId: string): Promise<Habit[]> {
  const rows = await db
    .select({ h: habits, categoryName: categories.name })
    .from(habits)
    .leftJoin(categories, eq(categories.id, habits.categoryId))
    .where(and(eq(habits.userId, userId), isNull(habits.deletedAt)))
    .orderBy(asc(habits.sortOrder), asc(habits.createdAt));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.h.id);

  const versionRows = await db
    .select({ v: habitVersions, s: habitSchedules })
    .from(habitVersions)
    .leftJoin(habitSchedules, eq(habitSchedules.habitVersionId, habitVersions.id))
    .where(inArray(habitVersions.habitId, ids))
    .orderBy(asc(habitVersions.effectiveFrom));
  const pauseRows = await db.select().from(habitPauses).where(inArray(habitPauses.habitId, ids)).orderBy(asc(habitPauses.fromDate));

  const versionsBy = new Map<string, HabitVersion[]>();
  for (const { v, s } of versionRows) {
    const list = versionsBy.get(v.habitId) ?? [];
    list.push({
      id: v.id,
      effectiveFrom: v.effectiveFrom,
      effectiveTo: v.effectiveTo,
      type: v.type as HabitType,
      visual: v.visual as HabitVisual,
      target: v.target,
      unit: v.unit,
      weekdays: s?.kind === "weekdays" ? (s.weekdays ?? undefined) : undefined,
      period: s?.kind === "frequency" ? "week" : undefined,
      slots: v.config.slots,
      quickAdds: v.config.quickAdds,
    });
    versionsBy.set(v.habitId, list);
  }

  return rows.map(({ h, categoryName }) => {
    const versions = versionsBy.get(h.id) ?? [];
    const current = versions[versions.length - 1];
    return {
      id: h.id,
      name: h.name,
      description: h.description ?? undefined,
      categoryId: h.categoryId ?? "",
      categoryName: categoryName ?? undefined,
      icon: h.icon,
      color: h.color as BrandColor,
      status: h.status,
      startDate: h.startDate,
      endDate: h.endDate,
      sortOrder: h.sortOrder,
      linkedBookId: h.linkedBookId,
      reminder: h.reminder ?? null,
      wearableActivity: (h.wearableActivity as WearableActivity | null) ?? null,
      type: current?.type ?? "boolean",
      visual: current?.visual ?? "ring",
      target: current?.target ?? 1,
      unit: current?.unit ?? "",
      weekdays: current?.weekdays,
      period: current?.period,
      slots: current?.slots,
      quickAdds: current?.quickAdds,
      versions,
      pauses: pauseRows.filter((p) => p.habitId === h.id).map((p) => ({ from: p.fromDate, to: p.toDate })),
    } satisfies Habit;
  });
}

export async function getHabit(db: DB, userId: string, habitId: string): Promise<Habit> {
  const all = await loadHabits(db, userId);
  const h = all.find((x) => x.id === habitId);
  if (!h) throw new NotFoundError("Habit not found", "habit");
  return h;
}

async function assertOwned(db: DB, userId: string, habitId: string) {
  const [row] = await db
    .select({ id: habits.id, startDate: habits.startDate, endDate: habits.endDate, status: habits.status })
    .from(habits)
    .where(and(eq(habits.id, habitId), eq(habits.userId, userId), isNull(habits.deletedAt)));
  if (!row) throw new NotFoundError("Habit not found", "habit");
  return row;
}

async function assertCategory(db: DB, userId: string, categoryId: string | null) {
  if (!categoryId) return;
  const [row] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));
  if (!row) throw new NotFoundError("Category not found", "category");
}

/* ------------------------------------------------------------------ write */

function scheduleOf(input: Pick<HabitInput, "type" | "weekdays">) {
  if (input.type === "frequency") return { kind: "frequency" as const, weekdays: null, period: "week" as const };
  if (input.weekdays?.length && input.weekdays.length < 7) return { kind: "weekdays" as const, weekdays: [...input.weekdays].sort(), period: null };
  return { kind: "daily" as const, weekdays: null, period: null };
}

function versionConfig(input: HabitInput): { slots?: Slot[]; quickAdds?: number[] } {
  return {
    ...(input.slots?.length ? { slots: input.slots } : {}),
    ...(input.quickAdds?.length ? { quickAdds: input.quickAdds } : {}),
  };
}

async function insertVersion(db: DB, habitId: string, from: ISODate, input: HabitInput) {
  const id = uuidv7();
  await db.insert(habitVersions).values({
    id,
    habitId,
    effectiveFrom: from,
    type: input.type,
    visual: input.visual,
    target: input.target,
    unit: input.unit,
    config: versionConfig(input),
  });
  const s = scheduleOf(input);
  await db.insert(habitSchedules).values({ habitVersionId: id, kind: s.kind, weekdays: s.weekdays, period: s.period, periodTarget: s.kind === "frequency" ? input.target : null });
  return id;
}

export async function createHabit(db: DB, userId: string, input: HabitInput): Promise<string> {
  await assertCategory(db, userId, input.categoryId);
  return db.transaction(async (tx) => {
    const id = uuidv7();
    const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${habits.sortOrder}), 0)` }).from(habits).where(eq(habits.userId, userId));
    await tx.insert(habits).values({
      id,
      userId,
      categoryId: input.categoryId,
      name: input.name,
      description: input.description || null,
      icon: input.icon,
      color: input.color,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      sortOrder: Number(max) + 1,
      linkedBookId: input.linkedBookId ?? null,
      templateKey: input.templateKey ?? null,
      reminder: normalizeReminder(input.reminder),
      wearableActivity: activityOf(input),
    });
    await insertVersion(tx, id, input.startDate, input);
    return id;
  });
}

function paramsChanged(v: HabitVersion | undefined, input: HabitInput) {
  if (!v) return true;
  const s = scheduleOf(input);
  const cur = JSON.stringify({ t: v.type, vi: v.visual, ta: v.target, u: v.unit, w: v.weekdays ?? null, p: v.period ?? null, sl: v.slots ?? null, q: v.quickAdds ?? null });
  const next = JSON.stringify({
    t: input.type, vi: input.visual, ta: input.target, u: input.unit, w: s.weekdays ?? null, p: s.period ?? null,
    sl: input.slots?.length ? input.slots : null, q: input.quickAdds?.length ? input.quickAdds : null,
  });
  return cur !== next;
}

/**
 * Update a habit. Identity fields change in place; scoring parameters create
 * a new version effective `applyFrom` (the earlier version is closed the day before).
 * Returns the dates whose daily aggregate must be recomputed.
 */
export async function updateHabit(db: DB, userId: string, habitId: string, input: HabitInput, applyFrom: ISODate): Promise<{ recomputeFrom: ISODate | null }> {
  await assertOwned(db, userId, habitId);
  await assertCategory(db, userId, input.categoryId);
  const habit = await getHabit(db, userId, habitId);

  return db.transaction(async (tx) => {
    await tx
      .update(habits)
      .set({
        name: input.name,
        description: input.description || null,
        categoryId: input.categoryId,
        icon: input.icon,
        color: input.color,
        endDate: input.endDate ?? null,
        linkedBookId: input.linkedBookId ?? null,
        reminder: normalizeReminder(input.reminder),
        wearableActivity: activityOf(input),
        updatedAt: new Date(),
      })
      .where(and(eq(habits.id, habitId), eq(habits.userId, userId)));

    const from = applyFrom < habit.startDate ? habit.startDate : applyFrom;
    const versions = habit.versions ?? [];
    const current = [...versions].reverse().find((v) => v.effectiveFrom <= from) ?? versions[0];
    if (!paramsChanged(current, input)) return { recomputeFrom: null };

    // Drop versions scheduled after `from` (superseded by this edit).
    const future = versions.filter((v) => v.effectiveFrom > from && v.id).map((v) => v.id!);
    if (future.length) await tx.delete(habitVersions).where(inArray(habitVersions.id, future));

    if (current?.id && current.effectiveFrom === from) {
      // Same-day edit: nothing in the past depends on this version yet beyond `from` itself.
      await tx.delete(habitVersions).where(eq(habitVersions.id, current.id));
    } else if (current?.id) {
      await tx.update(habitVersions).set({ effectiveTo: addDays(from, -1) }).where(eq(habitVersions.id, current.id));
    }
    await insertVersion(tx, habitId, from, input);
    return { recomputeFrom: from };
  });
}

export async function pauseHabit(db: DB, userId: string, habitId: string, today: ISODate) {
  const h = await assertOwned(db, userId, habitId);
  if (h.status === "paused") return;
  await db.transaction(async (tx) => {
    await tx.insert(habitPauses).values({ id: uuidv7(), habitId, fromDate: today < h.startDate ? h.startDate : today });
    await tx.update(habits).set({ status: "paused", updatedAt: new Date() }).where(eq(habits.id, habitId));
  });
}

export async function resumeHabit(db: DB, userId: string, habitId: string, today: ISODate) {
  const h = await assertOwned(db, userId, habitId);
  if (h.status !== "paused") return;
  await db.transaction(async (tx) => {
    const open = await tx.select().from(habitPauses).where(and(eq(habitPauses.habitId, habitId), isNull(habitPauses.toDate)));
    for (const p of open) {
      if (p.fromDate >= today) await tx.delete(habitPauses).where(eq(habitPauses.id, p.id));
      else await tx.update(habitPauses).set({ toDate: addDays(today, -1) }).where(eq(habitPauses.id, p.id));
    }
    await tx.update(habits).set({ status: "active", updatedAt: new Date() }).where(eq(habits.id, habitId));
  });
}

export async function archiveHabit(db: DB, userId: string, habitId: string, today: ISODate) {
  const h = await assertOwned(db, userId, habitId);
  await db
    .update(habits)
    .set({ status: "archived", endDate: h.endDate && h.endDate < today ? h.endDate : today < h.startDate ? h.startDate : today, updatedAt: new Date() })
    .where(eq(habits.id, habitId));
}

export async function unarchiveHabit(db: DB, userId: string, habitId: string) {
  await assertOwned(db, userId, habitId);
  await db.update(habits).set({ status: "active", endDate: null, updatedAt: new Date() }).where(eq(habits.id, habitId));
}

/** Soft delete: hidden everywhere, recoverable from the database if needed. */
export async function deleteHabit(db: DB, userId: string, habitId: string) {
  await assertOwned(db, userId, habitId);
  await db.update(habits).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(habits.id, habitId));
}

/** Dates on/after `from` that already have an aggregate (to refresh their snapshot). */
export async function aggregatedDatesFrom(db: DB, habitId: string, from: ISODate): Promise<ISODate[]> {
  const rows = await db
    .select({ d: dailyProgress.localDate })
    .from(dailyProgress)
    .where(and(eq(dailyProgress.habitId, habitId), gte(dailyProgress.localDate, from)));
  return rows.map((r) => r.d);
}
