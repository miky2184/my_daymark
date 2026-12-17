/**
 * Locale-aware formatting for numbers and calendar dates. Calendar days are ISO strings
 * (YYYY-MM-DD) formatted at UTC midnight, so the weekday never shifts with the host timezone.
 */
import type { ISODate } from "@/lib/domain/dates";
import { diffDays } from "@/lib/domain/dates";
import { intlTag, type Locale } from "./config";
import { getMessages } from "./messages";

const utc = (d: ISODate) => new Date(`${d}T00:00:00Z`);

function build(locale: Locale) {
  const tag = intlTag(locale);
  const nf = new Intl.NumberFormat(tag);
  const day = (opts: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(tag, { timeZone: "UTC", ...opts });
    return (d: ISODate) => f.format(utc(d));
  };
  const date = {
    weekdayLong: day({ weekday: "long" }),
    weekdayShort: day({ weekday: "short" }),
    weekdayNarrow: day({ weekday: "narrow" }),
    dayMonth: day({ day: "numeric", month: "long" }),
    dayMonthShort: day({ day: "numeric", month: "short" }),
    dayMonthYear: day({ day: "numeric", month: "long", year: "numeric" }),
    monthShort: day({ month: "short" }),
    monthLong: day({ month: "long" }),
    monthYear: day({ month: "long", year: "numeric" }),
    full: day({ weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    dayNum: (d: ISODate) => String(Number(d.slice(8, 10))),
  };
  const common = getMessages(locale).common;
  return {
    locale,
    tag,
    /** Grouped integer, e.g. 12,500 / 12.500 */
    int: (n: number) => nf.format(Math.round(n)),
    number: (n: number, opts?: Intl.NumberFormatOptions) => (opts ? new Intl.NumberFormat(tag, opts) : nf).format(n),
    date,
    /** Instant (timestamp) in the viewer's zone, e.g. a session's last activity. */
    dateTime: (at: Date | string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" }) =>
      new Intl.DateTimeFormat(tag, opts).format(typeof at === "string" ? new Date(at) : at),
    /** "Today", "Yesterday", weekday within a week, else day + month. */
    relativeDay(d: ISODate, today: ISODate) {
      const diff = diffDays(today, d);
      if (diff === 0) return common.today;
      if (diff === 1) return common.yesterday;
      if (diff > 1 && diff < 7) return date.weekdayLong(d);
      return date.dayMonth(d);
    },
    /** Capitalises the first letter (Italian weekday/month names are lower case). */
    cap: (s: string) => (s ? s[0].toLocaleUpperCase(tag) + s.slice(1) : s),
  };
}

export type Format = ReturnType<typeof build>;
const cache = new Map<Locale, Format>();

export function getFormat(locale: Locale): Format {
  let f = cache.get(locale);
  if (!f) cache.set(locale, (f = build(locale)));
  return f;
}
