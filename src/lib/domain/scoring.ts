/**
 * Pure scoring rules shared by server analytics and optimistic client
 * updates. See ARCHITECTURE.md §3.2–3.4.
 */
import { addDays, dateRange, diffDays, isoWeekday, lastNDays, startOfWeek, type ISODate } from "./dates";
import { emptyLog, type DayLog, type DayLogs, type Habit, type HabitVersion } from "./types";

export function logFor(logs: DayLogs, date: ISODate, habitId: string): DayLog {
  return logs[date]?.[habitId] ?? emptyLog();
}

export function versionAt(h: Habit, date: ISODate): HabitVersion | undefined {
  if (!h.versions?.length) return undefined;
  let found: HabitVersion | undefined;
  for (const v of h.versions) {
    if (v.effectiveFrom <= date && (!v.effectiveTo || date <= v.effectiveTo)) {
      if (!found || v.effectiveFrom > found.effectiveFrom) found = v;
    }
  }
  // Before the first version (shouldn't happen past startDate): fall back to the earliest.
  return found ?? [...h.versions].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))[0];
}

/** The habit with the parameters that applied on `date` (history never uses today's target). */
export function habitAt(h: Habit, date: ISODate): Habit {
  const v = versionAt(h, date);
  if (!v) return h;
  return {
    ...h,
    type: v.type,
    visual: v.visual,
    target: v.target,
    unit: v.unit,
    weekdays: v.weekdays,
    period: v.period,
    slots: v.slots,
    quickAdds: v.quickAdds,
  };
}

export function isPaused(h: Habit, date: ISODate): boolean {
  return !!h.pauses?.some((p) => p.from <= date && (!p.to || date <= p.to));
}

/** Whether the habit exists on this date (started, not ended, not paused), scheduled or not. */
export function isLive(h: Habit, date: ISODate): boolean {
  if (date < h.startDate) return false;
  if (h.endDate && date > h.endDate) return false;
  return !isPaused(h, date);
}

/** Is the habit expected on this date? Unscheduled days never count against the user. */
export function isScheduled(h: Habit, date: ISODate): boolean {
  if (!isLive(h, date)) return false;
  const v = habitAt(h, date);
  if (v.type === "frequency") return false; // scored per period, not per day
  if (v.weekdays?.length && !v.weekdays.includes(isoWeekday(date))) return false;
  return true;
}

/** Occurrences in the ISO week containing `date`, up to `date` inclusive. */
export function periodCount(h: Habit, logs: DayLogs, date: ISODate, upTo: ISODate = addDays(startOfWeek(date), 6)): number {
  const from = startOfWeek(date);
  let n = 0;
  for (const d of dateRange(from, upTo)) if (logFor(logs, d, h.id).value >= 1) n++;
  return n;
}

/** Completion ratio for a single habit on a single day, 0..1 */
export function habitRatio(h: Habit, log: DayLog, ctx?: { logs: DayLogs; date: ISODate }): number {
  switch (h.type) {
    case "boolean":
      return log.value >= 1 ? 1 : 0;
    case "quantity":
    case "duration":
      return h.target > 0 ? Math.min(log.value / h.target, 1) : 0;
    case "counter":
      return h.target > 0 ? Math.min((h.slots?.length ? log.done.length : log.value) / h.target, 1) : 0;
    case "checklist": {
      const total = h.slots?.length ?? 0;
      return total ? Math.min(log.done.length / total, 1) : 0;
    }
    case "avoidance":
      return log.state === "kept" ? 1 : 0;
    case "frequency": {
      if (!ctx) return log.value >= 1 ? 1 : 0;
      return Math.min(periodCount(h, ctx.logs, ctx.date) / h.target, 1);
    }
  }
}

export interface DaySummary {
  date: ISODate;
  scheduled: number;
  completed: number;
  /** Average ratio across counted habits; null when nothing was scheduled. */
  score: number | null;
  perHabit: { habit: Habit; ratio: number; counted: boolean }[];
}

export function summarizeDay(habits: Habit[], logs: DayLogs, date: ISODate): DaySummary {
  const perHabit: DaySummary["perHabit"] = [];
  let sum = 0;
  let counted = 0;
  let completed = 0;
  for (const base of habits) {
    if (!isLive(base, date)) continue;
    const h = habitAt(base, date);
    const log = logFor(logs, date, h.id);
    if (h.type === "frequency") {
      // Frequency habits only ever add to a day (as a bonus), never subtract.
      const did = log.value >= 1;
      perHabit.push({ habit: h, ratio: habitRatio(h, log, { logs, date }), counted: did });
      if (did) {
        sum += 1;
        counted++;
        completed++;
      }
      continue;
    }
    if (!isScheduled(base, date)) continue;
    const r = habitRatio(h, log);
    perHabit.push({ habit: h, ratio: r, counted: true });
    sum += r;
    counted++;
    if (r >= 1) completed++;
  }
  return {
    date,
    scheduled: counted,
    completed,
    score: counted ? sum / counted : null,
    perHabit,
  };
}

export function scoreSeries(habits: Habit[], logs: DayLogs, today: ISODate, days: number): DaySummary[] {
  return lastNDays(today, days).map((d) => summarizeDay(habits, logs, d));
}

/* ------------------------------------------------------------------
   Streaks
   ------------------------------------------------------------------ */

export interface StreakInfo {
  current: number;
  best: number;
  /** For avoidance habits: date of the most recent violation. */
  lastViolation?: ISODate;
  unit: "days" | "weeks";
}

function dayDone(h: Habit, logs: DayLogs, d: ISODate) {
  return habitRatio(habitAt(h, d), logFor(logs, d, h.id)) >= 1;
}

export function habitStreak(h: Habit, logs: DayLogs, today: ISODate): StreakInfo {
  if (habitAt(h, today).type === "frequency") return frequencyStreak(h, logs, today);

  const days = dateRange(h.startDate, today);
  let best = 0;
  let run = 0;
  let lastViolation: ISODate | undefined;
  for (const d of days) {
    if (habitAt(h, d).type === "avoidance" && logFor(logs, d, h.id).state === "violated") lastViolation = d;
    if (!isScheduled(h, d)) continue;
    if (dayDone(h, logs, d)) {
      run++;
      best = Math.max(best, run);
    } else if (d !== today) {
      run = 0; // today still in progress: never breaks a streak
    }
  }
  return { current: run, best, lastViolation, unit: "days" };
}

function frequencyStreak(h: Habit, logs: DayLogs, today: ISODate): StreakInfo {
  let best = 0;
  let run = 0;
  const thisWeek = startOfWeek(today);
  for (let w = startOfWeek(h.startDate); w <= thisWeek; w = addDays(w, 7)) {
    if (isPaused(h, w) && isPaused(h, addDays(w, 6))) continue;
    const met = periodCount(h, logs, w) >= habitAt(h, w).target;
    if (met) {
      run++;
      best = Math.max(best, run);
    } else if (w !== thisWeek) {
      run = 0;
    }
  }
  return { current: run, best, unit: "weeks" };
}

/** Completion rate over the last `days`, counting only scheduled days. */
export function completionRate(h: Habit, logs: DayLogs, today: ISODate, days = 30): number | null {
  if (habitAt(h, today).type === "frequency") {
    let weeks = 0;
    let met = 0;
    const from = addDays(today, -(days - 1));
    for (let w = startOfWeek(from); w < startOfWeek(today); w = addDays(w, 7)) {
      if (w < startOfWeek(h.startDate)) continue;
      weeks++;
      if (periodCount(h, logs, w) >= habitAt(h, w).target) met++;
    }
    return weeks ? met / weeks : null;
  }
  let scheduled = 0;
  let done = 0;
  for (const d of lastNDays(addDays(today, -1), days)) {
    if (!isScheduled(h, d)) continue;
    scheduled++;
    if (dayDone(h, logs, d)) done++;
  }
  return scheduled ? done / scheduled : null;
}

export function daysSince(a: ISODate | undefined, today: ISODate): number | null {
  return a ? diffDays(today, a) : null;
}

/** Overall streak of "good days" (score ≥ threshold). Today never breaks it. */
export function dayStreak(series: DaySummary[], threshold = 0.8): number {
  let run = 0;
  for (let i = series.length - 1; i >= 0; i--) {
    const s = series[i];
    const isToday = i === series.length - 1;
    if (s.score === null) continue;
    if (s.score >= threshold) run++;
    else if (!isToday) break;
  }
  return run;
}
