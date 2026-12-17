/**
 * Calendar-date helpers. Days are plain ISO strings (YYYY-MM-DD) in the
 * user's timezone; arithmetic happens in UTC so DST never shifts a day.
 */
export type ISODate = string;

export const DEFAULT_TIMEZONE = "Europe/Rome";
const DAY_MS = 86_400_000;

export function todayIn(timeZone: string = DEFAULT_TIMEZONE, now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Minutes elapsed since local midnight in the given timezone. */
export function minutesIntoDay(timeZone: string = DEFAULT_TIMEZONE, now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

function toUTC(d: ISODate): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

function fromUTC(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  return fromUTC(toUTC(d) + n * DAY_MS);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(a) - toUTC(b)) / DAY_MS);
}

/** ISO weekday: 1 = Monday … 7 = Sunday */
export function isoWeekday(d: ISODate): number {
  const w = new Date(toUTC(d)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function startOfWeek(d: ISODate): ISODate {
  return addDays(d, 1 - isoWeekday(d));
}

export function dateRange(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let cur = from; cur <= to; cur = addDays(cur, 1)) out.push(cur);
  return out;
}

export function lastNDays(today: ISODate, n: number): ISODate[] {
  return dateRange(addDays(today, -(n - 1)), today);
}

// Display formatting lives in lib/i18n/format.ts (locale-aware).
