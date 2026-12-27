import { describe, expect, it } from "vitest";
import { accumulateProgress, plannedEnd, plannedValue, targetProgress, targetSeries, trendAt, weeklyPace, type Goal, type GoalEntry } from "@/lib/domain/goals";

const weight: Goal = {
  id: "g1",
  name: "Peso",
  kind: "target",
  unit: "kg",
  color: "lagoon",
  source: "manual",
  startValue: 90,
  targetValue: 85,
  rate: 1,
  period: null,
  startDate: "2026-12-01",
  habitIds: [],
  status: "active",
};

const savings: Goal = { ...weight, id: "g2", kind: "accumulate", unit: "€", startValue: null, targetValue: 100, rate: null, period: "month", startDate: "2026-10-15" };

let n = 0;
const e = (date: string, value: number, source: GoalEntry["source"] = "manual"): GoalEntry => ({ id: `e${String(n++).padStart(3, "0")}`, date, value, source });

describe("target goals", () => {
  it("plans a straight line from start to target, then holds", () => {
    expect(plannedValue(weight, "2026-12-01")).toBe(90);
    expect(plannedValue(weight, "2026-12-15")).toBe(88);
    expect(plannedValue(weight, "2027-03-01")).toBe(85);
    expect(plannedEnd(weight)).toBe("2027-01-05");
    expect(plannedValue({ ...weight, rate: null }, "2026-12-15")).toBeNull();
  });

  it("averages the last 7 days, one value per day (the latest)", () => {
    const entries = [e("2026-12-10", 89), e("2026-12-10", 88), e("2026-12-12", 88.4), e("2026-12-01", 95)];
    expect(trendAt(entries, "2026-12-12")).toBe(88.2);
    expect(trendAt(entries, "2026-11-20")).toBeNull();
  });

  it("measures the weekly pace only with readings spread over a week", () => {
    expect(weeklyPace([e("2026-12-20", 89), e("2026-12-22", 88.8)], "2026-12-22")).toBeNull();
    expect(weeklyPace([e("2026-12-01", 90), e("2026-12-08", 89), e("2026-12-15", 88)], "2026-12-15")).toBe(-1);
  });

  it("is on track within a quarter of the weekly rate, behind otherwise, done at the target", () => {
    const onTrack = targetProgress(weight, [e("2026-12-15", 88.2)], "2026-12-15");
    expect(onTrack.state).toBe("on_track");
    expect(onTrack.remaining).toBe(3.2);
    expect(onTrack.progress).toBeCloseTo(0.36);
    expect(targetProgress(weight, [e("2026-12-15", 88.5)], "2026-12-15").state).toBe("behind");
    expect(targetProgress(weight, [e("2026-12-28", 84.9)], "2026-12-28")).toMatchObject({ state: "done", remaining: 0, progress: 1 });
    expect(targetProgress(weight, [], "2026-12-28").state).toBe("no_data");
    expect(targetProgress({ ...weight, rate: null }, [e("2026-12-15", 89)], "2026-12-15").state).toBe("no_pace");
  });

  it("works upwards too (gaining)", () => {
    const gain = { ...weight, startValue: 60, targetValue: 65, rate: 0.5 };
    expect(targetProgress(gain, [e("2026-12-15", 61)], "2026-12-15").state).toBe("on_track");
    expect(targetProgress(gain, [e("2026-12-15", 60.2)], "2026-12-15").state).toBe("behind");
  });

  it("charts one row per day with readings, trend and plan", () => {
    const rows = targetSeries(weight, [e("2026-12-03", 89.8)], "2026-12-05");
    expect(rows[0]).toMatchObject({ date: "2026-12-01", value: null, planned: 90 });
    expect(rows.find((r) => r.date === "2026-12-03")).toMatchObject({ value: 89.8, trend: 89.8 });
    expect(rows.at(-1)?.date).toBe("2027-01-05"); // the plan's end is near: show it
  });
});

describe("accumulate goals", () => {
  it("sums the current period and counts met periods in a row", () => {
    const entries = [e("2026-10-20", 100), e("2026-11-03", 60), e("2026-11-25", 50), e("2026-12-02", 40), e("2026-12-20", 30)];
    const p = accumulateProgress(savings, entries, "2026-12-27");
    expect(p.current).toMatchObject({ start: "2026-12-01", end: "2026-12-31", total: 70, met: false });
    expect(p.remaining).toBe(30);
    expect(p.daysLeft).toBe(5);
    expect(p.history.map((h) => [h.start, h.total, h.met])).toEqual([
      ["2026-11-01", 110, true],
      ["2026-10-01", 100, true],
    ]);
    expect(p.streak).toBe(2);
    expect(p.total).toBe(280);
  });

  it("weekly periods start on Monday", () => {
    const weekly = { ...savings, period: "week" as const, targetValue: 25, startDate: "2026-12-14" };
    const p = accumulateProgress(weekly, [e("2026-12-21", 10), e("2026-12-27", 20)], "2026-12-27");
    expect(p.current).toMatchObject({ start: "2026-12-21", end: "2026-12-27", total: 30, met: true });
    expect(p.streak).toBe(1);
    expect(p.history).toHaveLength(1);
  });
});
