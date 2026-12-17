import { describe, expect, it } from "vitest";
import { addDays, dateRange } from "@/lib/domain/dates";
import { addedAmount, applyEntry, eventLabel, foldEntries, inverseEntry } from "@/lib/domain/entries";
import { getFormat } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";
import { completionRate, habitAt, habitRatio, habitStreak, isLive, isScheduled } from "@/lib/domain/scoring";
import { emptyLog, type DayLogs } from "@/lib/domain/types";
import { entry, habit } from "./helpers";

const minute = () => 600;

describe("entries fold", () => {
  it("is order-independent for the same events (sorted by occurredAt, then id)", () => {
    const h = habit();
    const a = { ...entry(h.id, "2026-03-01", "add", 500), occurredAt: "2026-03-01T08:00:00Z" };
    const b = { ...entry(h.id, "2026-03-01", "add", 250), occurredAt: "2026-03-01T09:00:00Z" };
    const c = { ...entry(h.id, "2026-03-01", "set", 1000), occurredAt: "2026-03-01T10:00:00Z" };
    const d = { ...entry(h.id, "2026-03-01", "add", 100), occurredAt: "2026-03-01T11:00:00Z" };
    expect(foldEntries(h, [a, b, c, d], minute).value).toBe(1100);
    expect(foldEntries(h, [d, c, b, a], minute).value).toBe(1100);
  });

  it("never goes below zero", () => {
    const h = habit();
    expect(foldEntries(h, [entry(h.id, "2026-03-01", "add", -300)], minute).value).toBe(0);
  });

  it("toggles slots idempotently", () => {
    const h = habit({ type: "counter", slots: [{ key: "am", label: "AM" }, { key: "pm", label: "PM" }] });
    let log = emptyLog();
    log = applyEntry(log, entry(h.id, "2026-03-01", "slot", 1, "am"), 1);
    log = applyEntry(log, entry(h.id, "2026-03-01", "slot", 1, "am"), 2);
    expect(log.done).toEqual(["am"]);
    log = applyEntry(log, entry(h.id, "2026-03-01", "slot", 0, "am"), 3);
    expect(log.done).toEqual([]);
  });

  it("inverseEntry undoes each kind", () => {
    const h = habit();
    const before = { value: 400, done: ["am"], state: "kept" as const };
    const base = { ...emptyLog(), ...before };
    for (const e of [entry(h.id, "2026-03-01", "add", 250), entry(h.id, "2026-03-01", "set", 900), entry(h.id, "2026-03-01", "slot", 0, "am"), entry(h.id, "2026-03-01", "violated")]) {
      const after = applyEntry(base, e, 1);
      const undone = applyEntry(after, inverseEntry(e, before, "undo", "2026-03-01T12:00:00Z"), 2);
      expect({ value: undone.value, done: undone.done, state: undone.state }).toEqual(before);
    }
  });
});

describe("activity events", () => {
  it("are stored as data and labelled in the viewer's language", () => {
    const h = habit();
    const log = foldEntries(h, [entry(h.id, "2026-03-01", "add", 1250), entry(h.id, "2026-03-01", "add", -250), entry(h.id, "2026-03-01", "violated")], minute);
    expect(log.events).toHaveLength(2); // the negative add (undo) is not shown
    expect(log.events[0]).toMatchObject({ kind: "add", value: 1250 });
    expect(log.events[0]).not.toHaveProperty("label");
    const label = (l: "en" | "it", i: number) => eventLabel(h, log.events[i], getMessages(l), getFormat(l));
    expect(label("en", 0)).toBe("+1,250 ml");
    expect(label("it", 0)).toBe("+1250 ml");
    expect(label("en", 1)).toBe("Slip noted — streak restarts");
    expect(label("it", 1)).toBe("Non rispettato: la serie riparte");
    expect(addedAmount(log.events[0])).toBe(1250);
  });

  it("falls back to the text of events cached before they were structured", () => {
    const legacy = { id: "x", habitId: "h", minute: 600, label: "+250 ml" };
    expect(eventLabel(habit(), legacy, getMessages("it"), getFormat("it"))).toBe("+250 ml");
    expect(addedAmount(legacy)).toBe(250);
  });
});

describe("versioned scoring", () => {
  // Target raised from 2000 to 3000 on 2026-03-10.
  const h = habit({
    target: 3000,
    versions: [
      { effectiveFrom: "2026-01-01", effectiveTo: "2026-03-09", type: "quantity", visual: "water_bottle", target: 2000, unit: "ml" },
      { effectiveFrom: "2026-03-10", effectiveTo: null, type: "quantity", visual: "water_bottle", target: 3000, unit: "ml" },
    ],
  });

  it("resolves the parameters that applied on each day", () => {
    expect(habitAt(h, "2026-03-09").target).toBe(2000);
    expect(habitAt(h, "2026-03-10").target).toBe(3000);
  });

  it("does not rewrite past completion when the target changes", () => {
    const logs: DayLogs = {};
    for (const d of dateRange("2026-03-01", "2026-03-12")) logs[d] = { [h.id]: { ...emptyLog(), value: 2500 } };
    expect(habitRatio(habitAt(h, "2026-03-05"), logs["2026-03-05"][h.id])).toBe(1);
    expect(habitRatio(habitAt(h, "2026-03-11"), logs["2026-03-11"][h.id])).toBeCloseTo(2500 / 3000);
    const s = habitStreak(h, logs, "2026-03-12");
    expect(s.best).toBeGreaterThanOrEqual(9); // Mar 1–9 still complete under the old target
    expect(s.current).toBe(0); // Mar 10 and 11 missed under the new one; today never breaks it
  });
});

describe("schedule, pauses and lifetime", () => {
  it("unscheduled and paused days never count against the user", () => {
    const h = habit({
      startDate: "2026-03-02",
      versions: [{ effectiveFrom: "2026-03-02", type: "boolean", visual: "ring", target: 1, unit: "", weekdays: [1, 3, 5] }],
      type: "boolean",
      pauses: [{ from: "2026-03-09", to: "2026-03-13" }],
    });
    const logs: DayLogs = {};
    // Done every Mon/Wed/Fri outside the pause, nothing else.
    for (const d of dateRange("2026-03-02", "2026-03-20")) {
      if (isScheduled(h, d)) logs[d] = { [h.id]: { ...emptyLog(), value: 1 } };
    }
    expect(isScheduled(h, "2026-03-03")).toBe(false); // Tuesday
    expect(isLive(h, "2026-03-11")).toBe(false); // paused
    expect(habitStreak(h, logs, "2026-03-20").current).toBe(6);
    expect(completionRate(h, logs, "2026-03-20", 19)).toBe(1);
  });

  it("an ended habit is not live after its end date", () => {
    const h = habit({ endDate: "2026-03-05" });
    expect(isLive(h, "2026-03-05")).toBe(true);
    expect(isLive(h, addDays("2026-03-05", 1))).toBe(false);
  });

  it("avoidance streak resets on a violation", () => {
    const h = habit({ type: "avoidance", target: 1, versions: [{ effectiveFrom: "2026-01-01", type: "avoidance", visual: "shield_streak", target: 1, unit: "" }] });
    const logs: DayLogs = {};
    for (const d of dateRange("2026-03-01", "2026-03-10")) logs[d] = { [h.id]: { ...emptyLog(), state: d === "2026-03-04" ? "violated" : "kept" } };
    const s = habitStreak(h, logs, "2026-03-10");
    expect(s.current).toBe(6);
    expect(s.lastViolation).toBe("2026-03-04");
  });

  it("frequency habits score per ISO week", () => {
    const h = habit({ type: "frequency", target: 3, period: "week", versions: [{ effectiveFrom: "2026-01-01", type: "frequency", visual: "week_dots", target: 3, unit: "runs", period: "week" }] });
    const logs: DayLogs = {};
    // Weeks of Mar 2 and Mar 9: three runs each. Week of Mar 16: one so far.
    for (const d of ["2026-03-02", "2026-03-04", "2026-03-06", "2026-03-10", "2026-03-12", "2026-03-14", "2026-03-17"]) logs[d] = { [h.id]: { ...emptyLog(), value: 1 } };
    const s = habitStreak(h, logs, "2026-03-18");
    expect(s.unit).toBe("weeks");
    expect(s.current).toBe(2);
  });
});
