import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import type { HabitInput } from "@/lib/validation/habit";
import type { Habit, ProgressEntry } from "@/lib/domain/types";
import { uuidv7 } from "@/lib/services/ids";

/** A throwaway in-memory Postgres with the real migrations applied. */
export async function testDb(): Promise<{ db: DB; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return { db: db as unknown as DB, close: () => client.close() };
}

export function habitInput(over: Partial<HabitInput> = {}): HabitInput {
  return {
    name: "Hydration",
    description: "",
    categoryId: null,
    type: "quantity",
    visual: "water_bottle",
    target: 2000,
    unit: "ml",
    icon: "droplet",
    color: "lagoon",
    startDate: "2026-01-01",
    endDate: null,
    quickAdds: [250],
    ...over,
  };
}

export function entry(habitId: string, localDate: string, kind: ProgressEntry["kind"], value: number | null = null, slotKey: string | null = null): ProgressEntry {
  return { id: uuidv7(), habitId, localDate, occurredAt: `${localDate}T10:00:00+01:00`, kind, value, slotKey };
}

/** A pure in-memory habit for domain tests. */
export function habit(over: Partial<Habit> = {}): Habit {
  const base = {
    id: "h1",
    name: "Water",
    description: "",
    categoryId: null,
    categoryName: null,
    type: "quantity",
    visual: "water_bottle",
    target: 2000,
    unit: "ml",
    icon: "droplet",
    color: "lagoon",
    startDate: "2026-01-01",
    endDate: null,
    status: "active",
    linkedBookId: null,
    sortOrder: 0,
    pauses: [],
    versions: [{ effectiveFrom: "2026-01-01", effectiveTo: null, type: "quantity", visual: "water_bottle", target: 2000, unit: "ml" }],
  } as unknown as Habit;
  return { ...base, ...over };
}
