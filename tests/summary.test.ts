import { describe, expect, it } from "vitest";
import { dateRange } from "@/lib/domain/dates";
import { buildSummary, periodContaining, previousPeriod, shiftPeriod } from "@/lib/domain/summary";
import type { DayLogs } from "@/lib/domain/types";
import { habit } from "./helpers";

describe("summary periods", () => {
  it("weeks run Monday to Sunday", () => {
    expect(periodContaining("week", "2026-12-17")).toEqual({ kind: "week", from: "2026-12-14", to: "2026-12-20", days: 7 });
    expect(previousPeriod("week", "2026-12-14")).toMatchObject({ from: "2026-12-07", to: "2026-12-13" });
  });

  it("months follow the calendar, leap years included", () => {
    expect(periodContaining("month", "2028-02-10")).toMatchObject({ from: "2028-02-01", to: "2028-02-29", days: 29 });
    expect(previousPeriod("month", "2027-01-01")).toMatchObject({ from: "2026-12-01", to: "2026-12-31", days: 31 });
    expect(shiftPeriod(periodContaining("month", "2026-12-17"), 1)).toMatchObject({ from: "2027-01-01", to: "2027-01-31" });
  });
});

describe("buildSummary", () => {
  it("counts done days, totals and the change against the previous period", () => {
    const h = habit(); // 2000 ml a day
    const logs: DayLogs = {};
    // Previous week: 2 of 7 days on target. This week: 5 of 7.
    for (const [i, d] of dateRange("2026-12-07", "2026-12-13").entries()) logs[d] = { h1: { value: i < 2 ? 2000 : 500, done: [], events: [] } };
    for (const [i, d] of dateRange("2026-12-14", "2026-12-20").entries()) logs[d] = { h1: { value: i < 5 ? 2500 : 1000, done: [], events: [] } };
    const s = buildSummary([h], logs, periodContaining("week", "2026-12-14"), "2026-12-21");
    const row = s.habits[0];
    expect(row).toMatchObject({ due: 7, done: 5, total: 14500 });
    expect(row.rate).toBeCloseTo(5 / 7);
    expect(row.previousRate).toBeCloseTo(2 / 7);
    expect(s.improved?.item.habit.id).toBe("h1");
    expect(s.inProgress).toBe(false);
    expect(s.stats.perfectDays).toBe(5);
  });

  it("compares a running period with the same days of the previous one", () => {
    const s = buildSummary([habit()], {}, periodContaining("week", "2026-12-16"), "2026-12-16");
    expect(s.inProgress).toBe(true);
    expect(s.series.map((d) => d.date)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]);
  });
});
