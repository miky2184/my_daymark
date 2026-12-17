import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { evaluateAchievements } from "@/lib/domain/achievements";
import { periodStats, weekdayProfile } from "@/lib/domain/analytics";
import { dateRange } from "@/lib/domain/dates";
import { scoreSeries } from "@/lib/domain/scoring";
import { emptyLog, type DayLogs } from "@/lib/domain/types";
import { books, readingSessions } from "@/lib/db/schema";
import type { DB } from "@/lib/db/types";
import { syncAchievements } from "@/lib/services/achievements";
import { searchOpenLibrary } from "@/lib/services/book-search";
import { createHabit, NotFoundError } from "@/lib/services/habits";
import { createBook, getBook, libraryStats, logPages, updateBook } from "@/lib/services/library";
import { loadLogs } from "@/lib/services/tracking";
import { loadHabits } from "@/lib/services/habits";
import { createUser } from "@/lib/services/users";
import { habit, habitInput, testDb } from "./helpers";

const TODAY = "2026-03-15";

describe("achievements (pure)", () => {
  const h = habit({ startDate: "2026-03-01", versions: [{ effectiveFrom: "2026-03-01", type: "quantity", visual: "water_bottle", target: 2000, unit: "ml" }] });
  const logs: DayLogs = {};
  for (const d of dateRange("2026-03-01", "2026-03-10")) logs[d] = { [h.id]: { ...emptyLog(), value: 2000 } };

  it("measures progress from real data", () => {
    const all = evaluateAchievements({ habits: [h], logs, today: TODAY, booksCompleted: 0 });
    const get = (k: string) => all.find((a) => a.def.key === k)!;
    expect(get("first_mark").unlocked).toBe(true);
    expect(get("perfect_day").unlocked).toBe(true);
    expect(get("steady_week").unlocked).toBe(true);
    expect(get("hydration_30")).toMatchObject({ unlocked: false, current: 10 });
    expect(get("bookworm").unlocked).toBe(false);
  });

  it("keeps an earned achievement unlocked even when the data no longer shows it", () => {
    const all = evaluateAchievements({ habits: [h], logs: {}, today: TODAY, booksCompleted: 0 }, { steady_week: "2026-03-08T10:00:00Z" });
    expect(all.find((a) => a.def.key === "steady_week")).toMatchObject({ unlocked: true, progress: 1 });
  });
});

describe("analytics (pure)", () => {
  it("summarises a period and a weekday profile", () => {
    const h = habit({ type: "boolean", target: 1, startDate: "2026-03-02", versions: [{ effectiveFrom: "2026-03-02", type: "boolean", visual: "ring", target: 1, unit: "" }] });
    const logs: DayLogs = {};
    // Done every day except Wednesdays (Mar 4, 11).
    for (const d of dateRange("2026-03-02", "2026-03-15")) if (d !== "2026-03-04" && d !== "2026-03-11") logs[d] = { [h.id]: { ...emptyLog(), value: 1 } };
    const series = scoreSeries([h], logs, "2026-03-15", 14);
    const s = periodStats(series);
    expect(s).toMatchObject({ perfectDays: 12, marks: 12, activeDays: 14, bestRun: 6 });
    expect(s.average).toBeCloseTo(12 / 14);
    const wd = weekdayProfile(series);
    expect(wd[2]).toMatchObject({ weekday: 3, sample: "2024-01-03", average: 0, days: 2 });
    expect(wd[0]).toMatchObject({ weekday: 1, average: 1 });
  });
});

describe("book search", () => {
  it("maps Open Library results and sends only the query", async () => {
    let called = "";
    const fake = (async (url: string) => {
      called = url;
      return new Response(
        JSON.stringify({
          docs: [
            { key: "/works/OL1W", title: "Deep Work", author_name: ["Cal Newport"], first_publish_year: 2016, number_of_pages_median: 296, isbn: ["1455586692", "9781455586691"], cover_i: 42 },
            { title: "broken doc without key" },
          ],
        }),
      );
    }) as unknown as typeof fetch;
    const r = await searchOpenLibrary("deep work unit-test", fake);
    expect(called).toContain("openlibrary.org/search.json");
    expect(called).toContain("q=deep+work+unit-test");
    expect(r).toEqual([
      { externalId: "/works/OL1W", title: "Deep Work", authors: ["Cal Newport"], year: 2016, totalPages: 296, isbn13: "9781455586691", coverUrl: "https://covers.openlibrary.org/b/id/42-M.jpg" },
    ]);
  });

  it("uses the isbn parameter for ISBN queries", async () => {
    let called = "";
    const fake = (async (url: string) => {
      called = url;
      return new Response(JSON.stringify({ docs: [] }));
    }) as unknown as typeof fetch;
    await searchOpenLibrary("978-0-7352-1129-2", fake);
    expect(called).toContain("isbn=9780735211292");
  });
});

describe("library and achievements (database)", () => {
  let db: DB;
  let close: () => Promise<void>;
  let user: { id: string; timezone: string };
  let other: { id: string; timezone: string };

  beforeAll(async () => {
    ({ db, close } = await testDb());
    user = { id: await createUser(db, { email: "reader@example.test", password: "a-long-test-password", displayName: "Reader" }), timezone: "Europe/Rome" };
    other = { id: await createUser(db, { email: "other@example.test", password: "a-long-test-password", displayName: "Other" }), timezone: "Europe/Rome" };
  });
  afterAll(() => close());

  it("logs pages on an unlinked book: session + auto-complete", async () => {
    const id = await createBook(db, user.id, { title: "Short book", authors: ["A. Writer"], totalPages: 50, status: "to_read", source: "manual" }, TODAY);
    await logPages(db, user, id, 30, TODAY, TODAY);
    let b = await getBook(db, user.id, id);
    expect(b).toMatchObject({ currentPage: 30, status: "reading", startedOn: TODAY });
    await logPages(db, user, id, 80, TODAY, TODAY); // clamped to 50
    b = await getBook(db, user.id, id);
    expect(b).toMatchObject({ currentPage: 50, status: "completed", finishedOn: TODAY });
    expect(b.sessions.map((s) => s.pagesRead).sort()).toEqual([20, 30]);
  });

  it("logs pages through the linked Reading habit", async () => {
    const id = await createBook(db, user.id, { title: "Linked book", authors: [], totalPages: 300, status: "reading", source: "manual" }, TODAY);
    const habitId = await createHabit(db, user.id, habitInput({ name: "Read", visual: "book", target: 20, unit: "pages", linkedBookId: id, startDate: "2026-03-01" }));
    await logPages(db, user, id, 25, TODAY, TODAY);
    const [b] = await db.select().from(books).where(eq(books.id, id));
    expect(b.currentPage).toBe(25);
    const habits = await loadHabits(db, user.id);
    const logs = await loadLogs(db, user, habits, TODAY);
    expect(logs[TODAY][habitId].value).toBe(25);
    const sessions = await db.select().from(readingSessions).where(eq(readingSessions.bookId, id));
    expect(sessions).toHaveLength(1);
    expect(sessions[0].progressEntryId).not.toBeNull();
  });

  it("status changes set the reading dates", async () => {
    const id = await createBook(db, user.id, { title: "Status book", authors: [], totalPages: 100, status: "to_read", source: "manual" }, TODAY);
    await updateBook(db, user.id, id, { status: "completed", rating: 4 }, TODAY);
    expect(await getBook(db, user.id, id)).toMatchObject({ status: "completed", currentPage: 100, startedOn: TODAY, finishedOn: TODAY, rating: 4 });
    await updateBook(db, user.id, id, { status: "reading" }, TODAY);
    expect(await getBook(db, user.id, id)).toMatchObject({ status: "reading", finishedOn: null });
  });

  it("another user cannot read or change the book", async () => {
    const id = await createBook(db, user.id, { title: "Private", authors: [], status: "to_read", source: "manual" }, TODAY);
    await expect(getBook(db, other.id, id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(logPages(db, other, id, 10, TODAY, TODAY)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("counts library stats", async () => {
    const s = await libraryStats(db, user.id, TODAY);
    expect(s.booksCompleted).toBe(1); // Short book (Status book was moved back to reading)
    expect(s.pagesThisYear).toBe(75);
    expect(s.year).toBe(2026);
  });

  it("persists unlocks once and reports them only the first time", async () => {
    const first = await syncAchievements(db, user, TODAY);
    expect(first.map((a) => a.key)).toEqual(expect.arrayContaining(["first_mark", "bookworm"]));
    expect(await syncAchievements(db, user, TODAY)).toEqual([]);
  });
});
