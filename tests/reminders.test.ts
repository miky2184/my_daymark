import { describe, expect, it } from "vitest";
import { pickSlot, reminderMinutes, reminderNeed, toMinutes } from "@/lib/domain/reminders";
import type { DayLog, Habit } from "@/lib/domain/types";

const base = { categoryId: "c", color: "lagoon", icon: "Droplet", status: "active", startDate: "2026-01-01" } as const;
const water: Habit = { ...base, id: "w", name: "Water", type: "quantity", visual: "water_bottle", target: 2000, unit: "ml", reminder: { kind: "interval", every: 3, from: "09:00", to: "21:00" } };
const teeth: Habit = {
  ...base, id: "t", name: "Teeth", type: "counter", visual: "tooth_slots", target: 3, unit: "times",
  slots: [{ key: "morning", label: "Morning" }, { key: "afternoon", label: "Afternoon" }, { key: "evening", label: "Evening" }],
  reminder: { kind: "times", times: ["07:30", "15:00", "21:00"] },
};
const log = (p: Partial<DayLog>): DayLog => ({ value: 0, done: [], events: [], ...p });

describe("reminder times", () => {
  it("expands an interval, end included", () => {
    expect(reminderMinutes(water.reminder)).toEqual(["09:00", "12:00", "15:00", "18:00", "21:00"].map(toMinutes));
  });
  it("sorts and dedupes fixed times", () => {
    expect(reminderMinutes({ kind: "times", times: ["21:00", "07:30", "21:00"] })).toEqual([450, 1260]);
  });
  it("ignores an empty or inverted range", () => {
    expect(reminderMinutes({ kind: "interval", every: 2, from: "20:00", to: "08:00" })).toEqual([]);
    expect(reminderMinutes(null)).toEqual([]);
  });
});

describe("reminderNeed", () => {
  it("skips an amount habit that is on pace", () => {
    // 3rd of 5 reminders expects 3/5 of 2000 ml = 1200.
    expect(reminderNeed(water, log({ value: 1250 }), 2, 5)).toBeNull();
    expect(reminderNeed(water, log({ value: 750 }), 2, 5)).toEqual({ kind: "pace", value: 750, expected: 1200 });
  });
  it("on the last reminder just says what is missing", () => {
    expect(reminderNeed(water, log({ value: 1900 }), 4, 5)).toEqual({ kind: "open", value: 1900 });
  });
  it("ties each fixed time to its slot", () => {
    const morningDone = log({ done: ["morning"] });
    expect(reminderNeed(teeth, morningDone, 0, 3)).toBeNull();
    expect(reminderNeed(teeth, morningDone, 2, 3)).toEqual({ kind: "slot", label: "Evening", group: undefined });
  });
  it("ties times to slot groups when they match", () => {
    const skin: Habit = {
      ...base, id: "s", name: "Skin", type: "checklist", visual: "skin_ritual", target: 4, unit: "",
      slots: [{ key: "a", label: "A", group: "Morning" }, { key: "b", label: "B", group: "Morning" }, { key: "c", label: "C", group: "Evening" }, { key: "d", label: "D", group: "Evening" }],
    };
    expect(reminderNeed(skin, log({ done: ["a"] }), 0, 2)).toEqual({ kind: "slot", label: "Morning", group: true });
    expect(reminderNeed(skin, log({ done: ["c", "d"] }), 1, 2)).toBeNull();
  });
  it("yes/no habits are simply open", () => {
    const vit: Habit = { ...base, id: "v", name: "Vitamins", type: "boolean", visual: "ring", target: 1, unit: "" };
    expect(reminderNeed(vit, log({}), 0, 1)).toEqual({ kind: "open", value: 0 });
  });
});

describe("pickSlot", () => {
  it("picks the slot of the nearest reminder time", () => {
    expect(pickSlot(teeth, log({}), toMinutes("14:10"))).toBe("afternoon");
    expect(pickSlot(teeth, log({}), toMinutes("22:30"))).toBe("evening");
  });
  it("moves on to the next open slot when that one is done", () => {
    expect(pickSlot(teeth, log({ done: ["afternoon"] }), toMinutes("15:00"))).toBe("evening");
    expect(pickSlot(teeth, log({ done: ["afternoon", "evening"] }), toMinutes("15:00"))).toBe("morning");
  });
  it("uses the time of day without reminders, and null when all done", () => {
    const plain = { ...teeth, reminder: null };
    expect(pickSlot(plain, log({}), toMinutes("08:00"))).toBe("morning");
    expect(pickSlot(plain, log({}), toMinutes("19:00"))).toBe("evening");
    expect(pickSlot(plain, log({ done: ["morning", "afternoon", "evening"] }), 600)).toBeNull();
  });
});
