/** Weekly and monthly summaries: pure functions shared by the Summary page and the push reminder. */
import { periodStats, type PeriodStats } from "./analytics";
import { addDays, dateRange, diffDays, startOfWeek, type ISODate } from "./dates";
import { habitAt, habitStreak, isLive, logFor, summarizeDay, type DaySummary } from "./scoring";
import type { DayLogs, Habit } from "./types";

export type PeriodKind = "week" | "month";

export interface PeriodRange {
  kind: PeriodKind;
  from: ISODate;
  to: ISODate;
  days: number;
}

function range(kind: PeriodKind, from: ISODate, to: ISODate): PeriodRange {
  return { kind, from, to, days: diffDays(to, from) + 1 };
}

/** The ISO week (Monday–Sunday) or calendar month containing `date`. */
export function periodContaining(kind: PeriodKind, date: ISODate): PeriodRange {
  if (kind === "week") {
    const from = startOfWeek(date);
    return range(kind, from, addDays(from, 6));
  }
  const from = `${date.slice(0, 7)}-01`;
  const [y, m] = from.split("-").map(Number);
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return range(kind, from, addDays(nextMonth, -1));
}

/** The period just before `p` (or `n` periods away). */
export function shiftPeriod(p: PeriodRange, n: number): PeriodRange {
  let cur = p;
  for (let i = 0; i < Math.abs(n); i++) cur = periodContaining(cur.kind, n < 0 ? addDays(cur.from, -1) : addDays(cur.to, 1));
  return cur;
}

/** The last complete week / month before `today`. */
export function previousPeriod(kind: PeriodKind, today: ISODate): PeriodRange {
  return shiftPeriod(periodContaining(kind, today), -1);
}

export interface HabitSummary {
  habit: Habit;
  /** Days the habit was due (frequency: days it was done). */
  due: number;
  done: number;
  rate: number | null;
  previousRate: number | null;
  /** Sum of logged values (quantity, duration, counter without steps); null for other types. */
  total: number | null;
  /** Average over the days something was logged. */
  average: number | null;
  /** Avoidance: days marked as a slip. */
  slips: number;
  /** Frequency: weeks of the period whose target was met / weeks considered. */
  weeksMet?: { met: number; of: number };
  bestStreak: number;
}

export interface Summary {
  range: PeriodRange;
  previous: PeriodRange;
  /** True while the period is still running (it contains today). */
  inProgress: boolean;
  series: DaySummary[];
  stats: PeriodStats;
  previousStats: PeriodStats;
  habits: HabitSummary[];
  best: HabitSummary | null;
  improved: { item: HabitSummary; delta: number } | null;
  attention: HabitSummary | null;
}

const VALUE_TYPES = new Set(["quantity", "duration", "counter"]);

function habitSummary(base: Habit, logs: DayLogs, days: ISODate[], prevDays: ISODate[], today: ISODate): HabitSummary {
  const rateOver = (list: ISODate[]) => {
    let due = 0;
    let done = 0;
    for (const d of list) {
      if (!isLive(base, d)) continue;
      const e = summarizeDay([base], logs, d).perHabit[0];
      if (!e || !e.counted) continue;
      due++;
      if (habitAt(base, d).type === "frequency" ? logFor(logs, d, base.id).value >= 1 : e.ratio >= 1) done++;
    }
    return { due, done };
  };
  const cur = rateOver(days);
  const prev = rateOver(prevDays);
  const last = days[days.length - 1];
  const h = habitAt(base, last);

  let total: number | null = null;
  let logged = 0;
  let slips = 0;
  for (const d of days) {
    const log = logFor(logs, d, base.id);
    if (log.state === "violated") slips++;
    if (!VALUE_TYPES.has(habitAt(base, d).type) || habitAt(base, d).slots?.length) continue;
    total = (total ?? 0) + log.value;
    if (log.value > 0) logged++;
  }

  let weeksMet: HabitSummary["weeksMet"];
  if (h.type === "frequency") {
    const weeks = [...new Set(days.map(startOfWeek))];
    let met = 0;
    for (const w of weeks) {
      const n = dateRange(w, addDays(w, 6)).filter((d) => logFor(logs, d, base.id).value >= 1).length;
      if (n >= h.target) met++;
    }
    weeksMet = { met, of: weeks.length };
  }

  const isFrequency = h.type === "frequency";
  return {
    habit: h,
    due: cur.due,
    done: cur.done,
    rate: isFrequency ? (weeksMet!.of ? weeksMet!.met / weeksMet!.of : null) : cur.due ? cur.done / cur.due : null,
    previousRate: isFrequency ? null : prev.due ? prev.done / prev.due : null,
    total,
    average: total !== null && logged ? total / logged : null,
    slips,
    weeksMet,
    bestStreak: habitStreak(base, logs, last < today ? last : today).best,
  };
}

export function buildSummary(habits: Habit[], logs: DayLogs, p: PeriodRange, today: ISODate): Summary {
  const prev = shiftPeriod(p, -1);
  const end = p.to < today ? p.to : today;
  const days = p.from <= end ? dateRange(p.from, end) : [];
  // Compare like with like: a running period against the same number of days of the previous one.
  const prevDays = dateRange(prev.from, addDays(prev.from, Math.max(0, days.length - 1))).filter((d) => d <= prev.to);
  const series = days.map((d) => summarizeDay(habits, logs, d));
  const previousSeries = prevDays.map((d) => summarizeDay(habits, logs, d));

  const rows = habits
    .filter((h) => days.some((d) => isLive(h, d)))
    .map((h) => habitSummary(h, logs, days, prevDays, today))
    .filter((r) => r.due > 0 || r.weeksMet)
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));

  const rated = rows.filter((r) => r.rate !== null && r.due >= Math.min(3, days.length));
  const best = rated[0] ?? null;
  const attention = rated.length > 1 && rated[rated.length - 1].rate! < 1 ? rated[rated.length - 1] : null;
  let improved: Summary["improved"] = null;
  for (const r of rated) {
    if (r.previousRate === null) continue;
    const delta = r.rate! - r.previousRate;
    if (delta > 0 && (!improved || delta > improved.delta)) improved = { item: r, delta };
  }

  return {
    range: p,
    previous: prev,
    inProgress: p.from <= today && today <= p.to,
    series,
    stats: periodStats(series),
    previousStats: periodStats(previousSeries),
    habits: rows,
    best,
    improved,
    attention: attention && attention !== best ? attention : null,
  };
}
