import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { books, dailyProgress, habitVersions } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { aggregatedDatesFrom, createHabit, getHabit, pauseHabit, updateHabit } from "@/lib/services/habits";
import { uuidv7 } from "@/lib/services/ids";
import { loadLogs, recomputeHabitDays, recordEntries } from "@/lib/services/tracking";
import { createUser } from "@/lib/services/users";
import { entry, habitInput, testDb } from "./helpers";

const TODAY = "2026-03-15";
let db: DB;
let close: () => Promise<void>;
let alice: { id: string; timezone: string };
let bob: { id: string; timezone: string };

beforeAll(async () => {
  ({ db, close } = await testDb());
  alice = { id: await createUser(db, { email: "alice@example.test", password: "a-long-test-password", displayName: "Alice" }), timezone: "Europe/Rome" };
  bob = { id: await createUser(db, { email: "bob@example.test", password: "another-long-password", displayName: "Bob" }), timezone: "Europe/Rome" };
});
afterAll(() => close());

async function dayRow(habitId: string, date: string) {
  const [r] = await db.select().from(dailyProgress).where(and(eq(dailyProgress.habitId, habitId), eq(dailyProgress.localDate, date)));
  return r;
}

describe("recordEntries", () => {
  it("is idempotent: replaying the same batch changes nothing", async () => {
    const h = await createHabit(db, alice.id, habitInput());
    const batch = [entry(h, TODAY, "add", 500), entry(h, TODAY, "add", 750)];
    const first = await recordEntries(db, alice, batch, { today: TODAY });
    const again = await recordEntries(db, alice, batch, { today: TODAY });
    expect(first.accepted).toHaveLength(2);
    expect(again.accepted).toHaveLength(2);
    expect(again.rejected).toEqual([]);
    expect((await dayRow(h, TODAY)).value).toBe(1250);
  });

  it("rejects another user's entry ids and habits", async () => {
    const h = await createHabit(db, alice.id, habitInput({ name: "Mine" }));
    const e = entry(h, TODAY, "add", 100);
    await recordEntries(db, alice, [e], { today: TODAY });

    const bobHabit = await createHabit(db, bob.id, habitInput({ name: "Bob's" }));
    const stolen = { ...e, habitId: bobHabit }; // same id, Bob's own habit
    const res = await recordEntries(db, bob, [stolen, entry(h, TODAY, "add", 1)], { today: TODAY });
    expect(res.accepted).toEqual([]);
    expect(res.rejected.map((r) => r.reason).sort()).toEqual(["conflict", "unknown_habit"]);
    expect((await dayRow(h, TODAY)).value).toBe(100);
  });

  it("rejects dates outside the window and before the habit started", async () => {
    const h = await createHabit(db, alice.id, habitInput({ startDate: "2026-03-01" }));
    const res = await recordEntries(db, alice, [entry(h, "2024-01-01", "add", 1), entry(h, "2026-02-20", "add", 1), entry(h, "2026-03-17", "add", 1)], { today: TODAY });
    expect(res.rejected.map((r) => r.reason)).toEqual(["out_of_window", "habit_not_live", "out_of_window"]);
  });

  it("moves the linked book and completes it on the last page", async () => {
    const bookId = uuidv7();
    await db.insert(books).values({ id: bookId, userId: alice.id, title: "Test book", totalPages: 100, currentPage: 80, status: "reading" });
    const h = await createHabit(db, alice.id, habitInput({ name: "Read", visual: "book", target: 20, unit: "pages", linkedBookId: bookId, quickAdds: [10] }));
    const r1 = await recordEntries(db, alice, [entry(h, TODAY, "add", 10)], { today: TODAY });
    expect(r1.books[0]).toMatchObject({ currentPage: 90, status: "reading" });
    const r2 = await recordEntries(db, alice, [entry(h, TODAY, "add", 25)], { today: TODAY });
    expect(r2.books[0]).toMatchObject({ currentPage: 100, status: "completed" });
    const [b] = await db.select().from(books).where(eq(books.id, bookId));
    expect(b.finishedOn).toBe(TODAY);
  });
});

describe("habit versioning", () => {
  it("a target edit keeps the past target in history and snapshots", async () => {
    const h = await createHabit(db, alice.id, habitInput({ startDate: "2026-03-01", target: 2000 }));
    await recordEntries(db, alice, [entry(h, "2026-03-10", "add", 2500), entry(h, "2026-03-14", "add", 2500), entry(h, TODAY, "add", 2500)], { today: TODAY });

    const { recomputeFrom } = await updateHabit(db, alice.id, h, habitInput({ startDate: "2026-03-01", target: 3000 }), TODAY);
    expect(recomputeFrom).toBe(TODAY);
    await recomputeHabitDays(db, alice, h, await aggregatedDatesFrom(db, h, recomputeFrom!), TODAY);

    const versions = await db.select().from(habitVersions).where(eq(habitVersions.habitId, h)).orderBy(habitVersions.effectiveFrom);
    expect(versions.map((v) => [v.effectiveFrom, v.effectiveTo, v.target])).toEqual([
      ["2026-03-01", "2026-03-14", 2000],
      [TODAY, null, 3000],
    ]);
    expect(await dayRow(h, "2026-03-14")).toMatchObject({ targetSnapshot: 2000, completed: true });
    expect(await dayRow(h, TODAY)).toMatchObject({ targetSnapshot: 3000, completed: false });
  });

  it("two edits on the same day replace the day's version instead of stacking", async () => {
    const h = await createHabit(db, alice.id, habitInput({ startDate: "2026-03-01" }));
    await updateHabit(db, alice.id, h, habitInput({ startDate: "2026-03-01", target: 2500 }), TODAY);
    await updateHabit(db, alice.id, h, habitInput({ startDate: "2026-03-01", target: 2800 }), TODAY);
    const habit = await getHabit(db, alice.id, h);
    expect(habit.versions?.map((v) => v.target)).toEqual([2000, 2800]);
  });

  it("renaming alone does not create a version", async () => {
    const h = await createHabit(db, alice.id, habitInput({ startDate: "2026-03-01" }));
    const { recomputeFrom } = await updateHabit(db, alice.id, h, habitInput({ startDate: "2026-03-01", name: "Water" }), TODAY);
    expect(recomputeFrom).toBeNull();
    expect((await getHabit(db, alice.id, h)).versions).toHaveLength(1);
  });

  it("pausing keeps history and hides the habit from new days", async () => {
    const h = await createHabit(db, alice.id, habitInput({ startDate: "2026-03-01" }));
    await recordEntries(db, alice, [entry(h, "2026-03-12", "add", 2000)], { today: TODAY });
    await pauseHabit(db, alice.id, h, TODAY);
    const habit = await getHabit(db, alice.id, h);
    const logs = await loadLogs(db, alice, [habit], TODAY);
    expect(logs["2026-03-12"]?.[h]?.value).toBe(2000);
    expect(habit.pauses?.[0]).toMatchObject({ from: TODAY });
  });

  it("another user cannot edit the habit", async () => {
    const h = await createHabit(db, alice.id, habitInput());
    await expect(updateHabit(db, bob.id, h, habitInput({ target: 1 }), TODAY)).rejects.toThrow();
  });
});
