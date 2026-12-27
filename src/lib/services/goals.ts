/**
 * Goals and their readings (see domain/goals.ts). Readings are typed in, or for weight
 * come from the Garmin scale through the wearable sync (one reading per day, updated in place).
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { ISODate } from "@/lib/domain/dates";
import type { Goal, GoalEntry } from "@/lib/domain/goals";
import type { BrandColor } from "@/lib/domain/types";
import { goalEntries, goals, habits } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import type { GoalInput } from "@/lib/validation/goal";
import { NotFoundError } from "./habits";
import { uuidv7 } from "./ids";

export interface GoalWithEntries extends Goal {
  entries: GoalEntry[];
}

type GoalRow = typeof goals.$inferSelect;

function toGoal(r: GoalRow): Goal {
  return {
    id: r.id,
    name: r.name,
    kind: r.kind,
    unit: r.unit,
    color: r.color as BrandColor,
    source: r.source,
    startValue: r.startValue,
    targetValue: r.targetValue,
    rate: r.rate,
    period: r.period,
    startDate: r.startDate,
    habitIds: r.habitIds ?? [],
    status: r.status,
  };
}

export async function listGoals(db: DB, userId: string): Promise<GoalWithEntries[]> {
  const rows = await db.select().from(goals).where(eq(goals.userId, userId)).orderBy(asc(goals.sortOrder), asc(goals.createdAt));
  if (!rows.length) return [];
  const entries = await db
    .select()
    .from(goalEntries)
    .where(and(eq(goalEntries.userId, userId), inArray(goalEntries.goalId, rows.map((r) => r.id))))
    .orderBy(asc(goalEntries.localDate), asc(goalEntries.createdAt));
  const by = new Map<string, GoalEntry[]>();
  for (const e of entries) {
    const list = by.get(e.goalId) ?? [];
    list.push({ id: e.id, date: e.localDate, value: e.value, source: e.source });
    by.set(e.goalId, list);
  }
  return rows.map((r) => ({ ...toGoal(r), entries: by.get(r.id) ?? [] }));
}

export async function getGoal(db: DB, userId: string, goalId: string): Promise<GoalWithEntries> {
  const goal = (await listGoals(db, userId)).find((g) => g.id === goalId);
  if (!goal) throw new NotFoundError("goal");
  return goal;
}

/** Linked habits must be the user's own. */
async function ownHabits(db: DB, userId: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.select({ id: habits.id }).from(habits).where(and(eq(habits.userId, userId), inArray(habits.id, ids)));
  const own = new Set(rows.map((r) => r.id));
  return ids.filter((id) => own.has(id));
}

function values(input: GoalInput) {
  const target = input.kind === "target";
  return {
    name: input.name,
    kind: input.kind,
    unit: input.unit,
    color: input.color,
    source: target ? input.source : ("manual" as const),
    startValue: target ? (input.startValue ?? null) : null,
    targetValue: input.targetValue,
    rate: target ? (input.rate ?? null) : null,
    period: target ? null : (input.period ?? "month"),
    startDate: input.startDate,
  };
}

export async function createGoal(db: DB, userId: string, input: GoalInput): Promise<string> {
  const id = uuidv7();
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${goals.sortOrder}), 0)` }).from(goals).where(eq(goals.userId, userId));
  await db.insert(goals).values({ id, userId, ...values(input), habitIds: await ownHabits(db, userId, input.habitIds), sortOrder: Number(max) + 1 });
  // The starting reading of a "reach a value" goal is its first point on the chart.
  if (input.kind === "target" && input.startValue != null && input.source === "manual") {
    await db.insert(goalEntries).values({ id: uuidv7(), goalId: id, userId, localDate: input.startDate, value: input.startValue, source: "manual" });
  }
  return id;
}

export async function updateGoal(db: DB, userId: string, goalId: string, input: GoalInput) {
  const rows = await db
    .update(goals)
    .set({ ...values(input), habitIds: await ownHabits(db, userId, input.habitIds), updatedAt: new Date() })
    .where(and(eq(goals.id, goalId), eq(goals.userId, userId)))
    .returning({ id: goals.id });
  if (!rows.length) throw new NotFoundError("goal");
}

export async function setGoalStatus(db: DB, userId: string, goalId: string, status: Goal["status"]) {
  const rows = await db.update(goals).set({ status, updatedAt: new Date() }).where(and(eq(goals.id, goalId), eq(goals.userId, userId))).returning({ id: goals.id });
  if (!rows.length) throw new NotFoundError("goal");
}

export async function deleteGoal(db: DB, userId: string, goalId: string) {
  await db.delete(goals).where(and(eq(goals.id, goalId), eq(goals.userId, userId)));
}

export async function addGoalEntry(db: DB, userId: string, goalId: string, entry: { date: ISODate; value: number }) {
  const [g] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.id, goalId), eq(goals.userId, userId)));
  if (!g) throw new NotFoundError("goal");
  await db.insert(goalEntries).values({ id: uuidv7(), goalId, userId, localDate: entry.date, value: entry.value, source: "manual" });
}

export async function deleteGoalEntry(db: DB, userId: string, entryId: string) {
  await db.delete(goalEntries).where(and(eq(goalEntries.id, entryId), eq(goalEntries.userId, userId)));
}

/**
 * Garmin weigh-ins into every active weight goal fed by the scale: one reading per day,
 * inserted or updated. Days before the goal's start are skipped. Returns rows changed.
 */
export async function upsertGarminWeights(db: DB, userId: string, weights: { date: ISODate; kg: number }[]): Promise<number> {
  if (!weights.length) return 0;
  const fed = await db
    .select({ id: goals.id, startDate: goals.startDate })
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.status, "active"), eq(goals.source, "garmin_weight")));
  if (!fed.length) return 0;
  const existing = await db
    .select({ goalId: goalEntries.goalId, date: goalEntries.localDate, value: goalEntries.value })
    .from(goalEntries)
    .where(and(eq(goalEntries.userId, userId), eq(goalEntries.source, "garmin"), inArray(goalEntries.goalId, fed.map((g) => g.id))))
    .orderBy(desc(goalEntries.localDate));
  const have = new Map(existing.map((e) => [`${e.goalId}|${e.date}`, e.value]));
  let changed = 0;
  for (const g of fed) {
    for (const w of weights) {
      if (w.date < g.startDate || have.get(`${g.id}|${w.date}`) === w.kg) continue;
      await db
        .insert(goalEntries)
        .values({ id: uuidv7(), goalId: g.id, userId, localDate: w.date, value: w.kg, source: "garmin" })
        .onConflictDoUpdate({ target: [goalEntries.goalId, goalEntries.localDate], targetWhere: sql`${goalEntries.source} = 'garmin'`, set: { value: w.kg } });
      changed++;
    }
  }
  return changed;
}

/** Whether any active goal reads the Garmin scale (the sync skips the call otherwise). */
export async function wantsGarminWeight(db: DB, userId: string) {
  const [row] = await db
    .select({ id: goals.id })
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.status, "active"), eq(goals.source, "garmin_weight")))
    .limit(1);
  return !!row;
}
