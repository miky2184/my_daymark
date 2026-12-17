/** Pure aggregations for the Analytics page (same series the dashboard uses). */
import { isoWeekday, startOfWeek, type ISODate } from "./dates";
import { completionRate, habitAt, habitStreak, type DaySummary } from "./scoring";
import type { DayLogs, Habit } from "./types";

export interface PeriodStats {
  /** Average day score over days with something scheduled (0..1), null if none. */
  average: number | null;
  perfectDays: number;
  marks: number;
  bestRun: number;
  /** Days with something scheduled. */
  activeDays: number;
}

export function periodStats(series: DaySummary[], goodThreshold = 0.8): PeriodStats {
  let sum = 0;
  let activeDays = 0;
  let perfectDays = 0;
  let marks = 0;
  let run = 0;
  let bestRun = 0;
  for (const s of series) {
    marks += s.completed;
    if (s.score === null) continue;
    activeDays++;
    sum += s.score;
    if (s.score >= 1) perfectDays++;
    if (s.score >= goodThreshold) bestRun = Math.max(bestRun, ++run);
    else run = 0;
  }
  return { average: activeDays ? sum / activeDays : null, perfectDays, marks, bestRun, activeDays };
}

export interface WeekdayAverage {
  /** ISO weekday, 1 = Monday … 7 = Sunday. */
  weekday: number;
  /** A date falling on that weekday, for locale-aware labels (f.date.weekdayShort). */
  sample: ISODate;
  average: number | null;
  days: number;
}

/** 2024-01-01 was a Monday: sample dates for ISO weekdays 1..7. */
const WEEKDAY_SAMPLES: ISODate[] = ["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05", "2024-01-06", "2024-01-07"];

/** Average score per ISO weekday (index 0 = Monday). Labels are left to the UI's formatter. */
export function weekdayProfile(series: DaySummary[]): WeekdayAverage[] {
  const acc = WEEKDAY_SAMPLES.map(() => ({ sum: 0, n: 0 }));
  for (const s of series) {
    if (s.score === null) continue;
    const i = isoWeekday(s.date) - 1;
    acc[i].sum += s.score;
    acc[i].n++;
  }
  return acc.map((a, i) => ({ weekday: i + 1, sample: WEEKDAY_SAMPLES[i], average: a.n ? a.sum / a.n : null, days: a.n }));
}

/** Weekly averages (ISO weeks), for long ranges where daily points are noise. */
export function weeklyAverages(series: DaySummary[]): { week: ISODate; average: number | null }[] {
  const out: { week: ISODate; sum: number; n: number }[] = [];
  for (const s of series) {
    const w = startOfWeek(s.date);
    let cur = out[out.length - 1];
    if (!cur || cur.week !== w) out.push((cur = { week: w, sum: 0, n: 0 }));
    if (s.score !== null) {
      cur.sum += s.score;
      cur.n++;
    }
  }
  return out.map((w) => ({ week: w.week, average: w.n ? w.sum / w.n : null }));
}

export interface HabitRow {
  habit: Habit;
  rate: number | null;
  previous: number | null;
  current: number;
  best: number;
  unit: "days" | "weeks";
  /** Weekly completion over the period, 0..1 or null when nothing was due. */
  weeks: (number | null)[];
}

export function habitRows(habits: Habit[], logs: DayLogs, today: ISODate, days: number, prevToday: ISODate, series: DaySummary[]): HabitRow[] {
  return habits.map((h) => {
    const s = habitStreak(h, logs, today);
    const byWeek = new Map<ISODate, { due: number; done: number }>();
    for (const d of series) {
      const e = d.perHabit.find((p) => p.habit.id === h.id);
      if (!e || !e.counted) continue;
      const w = startOfWeek(d.date);
      const cur = byWeek.get(w) ?? { due: 0, done: 0 };
      cur.due++;
      if (e.ratio >= 1) cur.done++;
      byWeek.set(w, cur);
    }
    const weeks = [...new Set(series.map((d) => startOfWeek(d.date)))].map((w) => {
      const v = byWeek.get(w);
      return v && v.due ? v.done / v.due : null;
    });
    return {
      habit: h,
      rate: completionRate(h, logs, today, days),
      previous: completionRate(h, logs, prevToday, days),
      current: s.current,
      best: s.best,
      unit: s.unit,
      weeks,
    };
  });
}

export interface Records {
  bestStreak: { habit: Habit; days: number } | null;
  bestWeek: { week: ISODate; average: number } | null;
  bestDayCount: { date: ISODate; completed: number } | null;
  mostConsistent: { habit: Habit; rate: number } | null;
}

export function personalRecords(habits: Habit[], logs: DayLogs, today: ISODate, series: DaySummary[]): Records {
  let bestStreak: Records["bestStreak"] = null;
  let mostConsistent: Records["mostConsistent"] = null;
  for (const h of habits) {
    const s = habitStreak(h, logs, today);
    if (s.unit === "days" && s.best > 0 && (!bestStreak || s.best > bestStreak.days)) bestStreak = { habit: h, days: s.best };
    if (habitAt(h, today).type === "frequency") continue;
    const r = completionRate(h, logs, today, 90);
    if (r !== null && (!mostConsistent || r > mostConsistent.rate)) mostConsistent = { habit: h, rate: r };
  }
  let bestWeek: Records["bestWeek"] = null;
  for (const w of weeklyAverages(series.slice(0, -1))) {
    if (w.average !== null && (!bestWeek || w.average > bestWeek.average)) bestWeek = { week: w.week, average: w.average };
  }
  let bestDayCount: Records["bestDayCount"] = null;
  for (const s of series) if (s.completed > 0 && (!bestDayCount || s.completed > bestDayCount.completed)) bestDayCount = { date: s.date, completed: s.completed };
  return { bestStreak, bestWeek, bestDayCount, mostConsistent };
}
