/**
 * Habit reminders as pure functions: when a habit's reminders fall, and whether one is
 * worth sending given what was already logged (the push loop and the tests share them).
 *  - "times": fixed times of day (e.g. 07:30, 15:00, 21:00);
 *  - "interval": every N hours between two times (e.g. every 3 h from 09:00 to 21:00).
 * The k-th of n reminders expects k/n of the day's target: a reminder is skipped when you
 * are on pace. On a habit with as many slots (or slot groups) as reminders, the k-th
 * reminder looks at the k-th slot only ("evening brushing missing").
 */
import type { DayLog, Habit, Slot } from "./types";

export type HabitReminder =
  | { kind: "times"; times: string[] }
  | { kind: "interval"; every: number; from: string; to: string };

export const MAX_REMINDER_TIMES = 6;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const fromMinutes = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** The day's reminder times in minutes since midnight, ascending and distinct. */
export function reminderMinutes(r: HabitReminder | null | undefined): number[] {
  if (!r) return [];
  if (r.kind === "times") return [...new Set(r.times.filter((x) => TIME_RE.test(x)).map(toMinutes))].sort((a, b) => a - b);
  const from = toMinutes(r.from);
  const to = toMinutes(r.to);
  const step = Math.round(r.every * 60);
  if (step <= 0 || to < from) return [];
  const out: number[] = [];
  for (let m = from; m <= to; m += step) out.push(m);
  return out;
}

/** Slots in reminder order: one per slot, or one per group when the reminders match the groups. */
function slotTargets(h: Habit, count: number): { label: string; keys: string[]; group?: boolean }[] | null {
  const slots: Slot[] = h.slots ?? [];
  if (!slots.length || !(h.type === "checklist" || h.type === "counter")) return null;
  if (count === slots.length) return slots.map((s) => ({ label: s.label, keys: [s.key] }));
  const groups = [...new Set(slots.map((s) => s.group ?? ""))];
  if (groups.length > 1 && count === groups.length) return groups.map((g) => ({ label: g, group: true, keys: slots.filter((s) => (s.group ?? "") === g).map((s) => s.key) }));
  return null;
}

export type ReminderNeed =
  /** A specific slot is still missing; with `group`, `label` is a slot group key ("Morning"). */
  | { kind: "slot"; label: string; group?: boolean }
  /** Behind pace: `expected` is where you should be by now. */
  | { kind: "pace"; value: number; expected: number }
  /** Still open (yes/no habits, or on the last reminder of an amount). */
  | { kind: "open"; value: number };

/**
 * Whether the reminder number `index` (0-based) of `count` should go out, for a habit
 * that is scheduled today and not complete yet. null = on track, skip it.
 */
export function reminderNeed(h: Habit, log: DayLog, index: number, count: number): ReminderNeed | null {
  const share = (index + 1) / count;
  const targets = slotTargets(h, count);
  if (targets) {
    const t = targets[index];
    return t.keys.every((k) => log.done.includes(k)) ? null : { kind: "slot", label: t.label, group: t.group };
  }
  if (h.slots?.length && (h.type === "checklist" || h.type === "counter")) {
    const expected = Math.ceil(h.slots.length * share - 1e-9);
    return log.done.length >= expected ? null : { kind: "open", value: log.done.length };
  }
  if (h.type === "quantity" || h.type === "duration" || h.type === "counter") {
    const expected = roundNice(h.target * share);
    if (log.value >= expected) return null;
    return index === count - 1 ? { kind: "open", value: log.value } : { kind: "pace", value: log.value, expected };
  }
  // boolean, frequency, avoidance: the caller only asks for open habits.
  return { kind: "open", value: log.value };
}

/** Whole numbers for most targets; one decimal for small ones (hours of sleep, litres). */
function roundNice(x: number) {
  return x >= 20 ? Math.round(x) : Math.round(x * 10) / 10;
}

/**
 * Which slot "I did it" means right now (quick log from a shortcut): the slot of the
 * nearest reminder time, else the time of day for morning/afternoon/evening keys, falling
 * back to the first slot still open. null = all done.
 */
export function pickSlot(h: Habit, log: DayLog, minute: number): string | null {
  const slots = h.slots ?? [];
  if (slots.every((s) => log.done.includes(s.key))) return null;
  let preferred: string | undefined;
  const mins = h.reminder?.kind === "times" ? reminderMinutes(h.reminder) : [];
  if (mins.length === slots.length) {
    let best = 0;
    mins.forEach((m, i) => {
      if (Math.abs(m - minute) < Math.abs(mins[best] - minute)) best = i;
    });
    preferred = slots[best].key;
  } else {
    const part = minute < 12 * 60 ? "morning" : minute < 18 * 60 ? "afternoon" : "evening";
    preferred = slots.find((s) => s.key === part)?.key;
  }
  // The preferred slot is done already: the next open one after it, then the earlier ones.
  const at = Math.max(0, slots.findIndex((s) => s.key === preferred));
  return [...slots.slice(at), ...slots.slice(0, at)].find((s) => !log.done.includes(s.key))!.key;
}
