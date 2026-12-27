/**
 * Goals: outcomes the habits work towards, measured now and then (not every day).
 *  - "target": reach a value at a steady pace, e.g. 80 kg losing 1 kg a week. Readings are
 *    smoothed with a 7-day average (one weigh-in says little: weight swings day to day).
 *  - "accumulate": put together an amount every week or month, e.g. save 100 € a month.
 * Pure functions: the UI and the server share them.
 */
import { addDays, startOfWeek, type ISODate } from "./dates";
import type { BrandColor } from "./types";

export type GoalKind = "target" | "accumulate";
/** Where readings come from: typed in, or the Garmin scale (weigh-ins, kg). */
export type GoalSource = "manual" | "garmin_weight";
export type GoalPeriod = "week" | "month";
export type GoalStatus = "active" | "archived";

export interface Goal {
  id: string;
  name: string;
  kind: GoalKind;
  unit: string;
  color: BrandColor;
  source: GoalSource;
  /** target: the value on startDate. */
  startValue: number | null;
  /** target: the value to reach; accumulate: the amount per period. */
  targetValue: number;
  /** target: planned change per week, as a positive number (null = no pace). */
  rate: number | null;
  /** accumulate: the period the amount refers to. */
  period: GoalPeriod | null;
  startDate: ISODate;
  /** Habits that lead to the goal: their consistency is shown next to it. */
  habitIds: string[];
  status: GoalStatus;
}

export interface GoalEntry {
  id: string;
  date: ISODate;
  value: number;
  source: "manual" | "garmin";
}

const DAY = 86_400_000;
const daysBetween = (a: ISODate, b: ISODate) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const round = (v: number, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits;

/* ------------------------------------------------------------------ target goals */

/** +1 when the value has to go up, -1 when down. */
export function direction(g: Pick<Goal, "startValue" | "targetValue">): 1 | -1 {
  return g.targetValue >= (g.startValue ?? g.targetValue) ? 1 : -1;
}

/** Where the plan says the value should be on `date` (null without a pace). */
export function plannedValue(g: Goal, date: ISODate): number | null {
  if (g.kind !== "target" || g.startValue == null || !g.rate) return null;
  const weeks = Math.max(0, daysBetween(g.startDate, date)) / 7;
  const v = g.startValue + direction(g) * g.rate * weeks;
  return round(direction(g) > 0 ? Math.min(v, g.targetValue) : Math.max(v, g.targetValue));
}

/** The day the plan reaches the target. */
export function plannedEnd(g: Goal): ISODate | null {
  if (g.kind !== "target" || g.startValue == null || !g.rate) return null;
  const weeks = Math.abs(g.targetValue - g.startValue) / g.rate;
  return addDays(g.startDate, Math.ceil(weeks * 7));
}

/** Average of the readings in the 7 days up to `date` (each day's last reading counts once). */
export function trendAt(entries: GoalEntry[], date: ISODate): number | null {
  const from = addDays(date, -6);
  const byDay = new Map<ISODate, number>();
  for (const e of sortEntries(entries)) if (e.date >= from && e.date <= date) byDay.set(e.date, e.value);
  if (!byDay.size) return null;
  return round([...byDay.values()].reduce((a, v) => a + v, 0) / byDay.size);
}

export function sortEntries(entries: GoalEntry[]): GoalEntry[] {
  return [...entries].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
}

/** Change per week over the last 28 days of readings (least squares); null with too little data. */
export function weeklyPace(entries: GoalEntry[], today: ISODate): number | null {
  const from = addDays(today, -27);
  const pts = sortEntries(entries).filter((e) => e.date >= from && e.date <= today);
  if (pts.length < 2) return null;
  const xs = pts.map((e) => daysBetween(from, e.date));
  if (Math.max(...xs) - Math.min(...xs) < 6) return null;
  const mx = xs.reduce((a, x) => a + x, 0) / xs.length;
  const my = pts.reduce((a, e) => a + e.value, 0) / pts.length;
  let num = 0;
  let den = 0;
  pts.forEach((e, i) => {
    num += (xs[i] - mx) * (e.value - my);
    den += (xs[i] - mx) ** 2;
  });
  return den ? round((num / den) * 7) : null;
}

export type TargetState = "no_data" | "done" | "on_track" | "behind" | "no_pace";

export interface TargetProgress {
  current: number | null;
  /** Date of the latest reading. */
  latestDate: ISODate | null;
  planned: number | null;
  /** 0..1 of the way from start to target. */
  progress: number;
  remaining: number | null;
  pace: number | null;
  state: TargetState;
  plannedEnd: ISODate | null;
}

export function targetProgress(g: Goal, entries: GoalEntry[], today: ISODate): TargetProgress {
  const sorted = sortEntries(entries);
  const latest = sorted.at(-1);
  const end = plannedEnd(g);
  if (!latest || g.startValue == null) {
    return { current: null, latestDate: null, planned: plannedValue(g, today), progress: 0, remaining: null, pace: null, state: "no_data", plannedEnd: end };
  }
  const current = trendAt(sorted, latest.date) ?? latest.value;
  const dir = direction(g);
  const span = Math.abs(g.targetValue - g.startValue);
  const done = dir * (current - g.targetValue) >= 0;
  const progress = span ? Math.min(1, Math.max(0, (dir * (current - g.startValue)) / span)) : 1;
  const planned = plannedValue(g, latest.date);
  // A quarter of a week's planned change is within the noise of a 7-day average.
  const tolerance = (g.rate ?? 0) * 0.25;
  const state: TargetState = done ? "done" : planned == null ? "no_pace" : dir * (current - planned) >= -tolerance ? "on_track" : "behind";
  return {
    current,
    latestDate: latest.date,
    planned: plannedValue(g, today),
    progress,
    remaining: done ? 0 : round(Math.abs(g.targetValue - current)),
    pace: weeklyPace(sorted, today),
    state,
    plannedEnd: end,
  };
}

/** Chart rows: one per day from the start (or first reading) to today or the plan's end. */
export function targetSeries(g: Goal, entries: GoalEntry[], today: ISODate) {
  const sorted = sortEntries(entries);
  const first = [g.startDate, sorted[0]?.date].filter(Boolean).sort()[0] as ISODate;
  const end = plannedEnd(g);
  const last = [today, sorted.at(-1)?.date ?? today, end && end > today && daysBetween(today, end) <= 120 ? end : today].sort().at(-1) as ISODate;
  const reading = new Map<ISODate, number>();
  for (const e of sorted) reading.set(e.date, e.value);
  const rows: { date: ISODate; value: number | null; trend: number | null; planned: number | null }[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) {
    rows.push({ date: d, value: reading.get(d) ?? null, trend: d <= (sorted.at(-1)?.date ?? first) ? trendAt(sorted, d) : null, planned: plannedValue(g, d) });
  }
  return rows;
}

/* ------------------------------------------------------------------ accumulate goals */

export function periodStart(period: GoalPeriod, date: ISODate): ISODate {
  return period === "week" ? startOfWeek(date) : (`${date.slice(0, 7)}-01` as ISODate);
}

export function periodEnd(period: GoalPeriod, start: ISODate): ISODate {
  if (period === "week") return addDays(start, 6);
  const [y, m] = start.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return addDays(next as ISODate, -1);
}

export interface PeriodTotal {
  start: ISODate;
  end: ISODate;
  total: number;
  met: boolean;
}

export interface AccumulateProgress {
  current: PeriodTotal;
  /** 0..1 of this period's amount. */
  progress: number;
  remaining: number;
  daysLeft: number;
  /** Earlier periods since the goal started, most recent first (up to 12). */
  history: PeriodTotal[];
  /** Everything put together since the start. */
  total: number;
  /** Periods met in a row, the current one included once it is met. */
  streak: number;
}

export function accumulateProgress(g: Goal, entries: GoalEntry[], today: ISODate): AccumulateProgress {
  const period = g.period ?? "month";
  const sum = (from: ISODate, to: ISODate) => round(entries.filter((e) => e.date >= from && e.date <= to).reduce((a, e) => a + e.value, 0));
  const start = periodStart(period, today);
  const end = periodEnd(period, start);
  const current = { start, end, total: sum(start, end), met: false };
  current.met = current.total >= g.targetValue;
  const history: PeriodTotal[] = [];
  const first = periodStart(period, g.startDate);
  for (let s = start; s > first && history.length < 12; ) {
    s = periodStart(period, addDays(s, -1));
    const e = periodEnd(period, s);
    const total = sum(s, e);
    history.push({ start: s, end: e, total, met: total >= g.targetValue });
  }
  let streak = current.met ? 1 : 0;
  for (const p of history) {
    if (!p.met) break;
    streak++;
  }
  return {
    current,
    progress: g.targetValue ? Math.min(1, current.total / g.targetValue) : 1,
    remaining: Math.max(0, round(g.targetValue - current.total)),
    daysLeft: daysBetween(today, end) + 1,
    history,
    total: sum(g.startDate, today),
    streak,
  };
}
