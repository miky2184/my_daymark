/**
 * Achievements: a fixed catalogue of gentle milestones, evaluated by pure
 * functions on the same data the UI uses. The server persists unlocks
 * (user_achievements) so an achievement never disappears once earned, even
 * when the 400-day data window moves on. See ARCHITECTURE.md ADR-012.
 */
import type { ISODate } from "./dates";
import { habitAt, habitStreak, scoreSeries, type DaySummary } from "./scoring";
import type { DayLogs, Habit } from "./types";

export type Tier = "bronze" | "silver" | "gold";

export interface AchievementContext {
  habits: Habit[];
  logs: DayLogs;
  today: ISODate;
  booksCompleted: number;
  /** Optional precomputed 365-day series (the dashboard already has it). */
  series?: DaySummary[];
}

/**
 * Names and descriptions live in the message catalogue under achievements.items[key]
 * (lib/i18n/messages/tracking.ts), so an unlock always reads in the viewer's language.
 */
export interface AchievementDef {
  key: AchievementKey;
  tier: Tier;
  /** lucide icon name, resolved in the UI */
  icon: string;
  color: "lime" | "lagoon" | "amber" | "ember" | "rose" | "royal" | "indigo" | "violet";
  target: number;
  /** Message key for the progress label (achievements.units), or a percentage. */
  unit?: "days" | "books" | "pages" | "%";
  measure: (m: Measures) => number;
}

export interface Measures {
  daysLogged: number;
  marks: number;
  perfectDays: number;
  bestGoodRun: number;
  bestHabitStreak: number;
  bestWaterStreak: number;
  bestAvoidanceStreak: number;
  pagesLogged: number;
  booksCompleted: number;
  monthAverage: number;
}

export type AchievementKey =
  | "first_mark" | "perfect_day" | "steady_week" | "streak_30" | "steady_month" | "hydration_30" | "clean_30"
  | "bookworm" | "pages_1000" | "library_5" | "marks_500" | "streak_100" | "consistency_90";

export const ACHIEVEMENTS: AchievementDef[] = [
  { key: "first_mark", tier: "bronze", icon: "sparkles", color: "lime", target: 1, measure: (m) => m.daysLogged },
  { key: "perfect_day", tier: "bronze", icon: "calendar-check", color: "lime", target: 1, measure: (m) => m.perfectDays },
  { key: "steady_week", tier: "bronze", icon: "medal", color: "ember", target: 7, unit: "days", measure: (m) => m.bestGoodRun },
  { key: "streak_30", tier: "silver", icon: "flame", color: "ember", target: 30, unit: "days", measure: (m) => m.bestHabitStreak },
  { key: "steady_month", tier: "silver", icon: "calendar-range", color: "royal", target: 30, unit: "days", measure: (m) => m.bestGoodRun },
  { key: "hydration_30", tier: "silver", icon: "droplets", color: "lagoon", target: 30, unit: "days", measure: (m) => m.bestWaterStreak },
  { key: "clean_30", tier: "silver", icon: "shield-check", color: "indigo", target: 30, unit: "days", measure: (m) => m.bestAvoidanceStreak },
  { key: "bookworm", tier: "bronze", icon: "book-open-check", color: "amber", target: 1, unit: "books", measure: (m) => m.booksCompleted },
  { key: "pages_1000", tier: "silver", icon: "book-open", color: "amber", target: 1000, unit: "pages", measure: (m) => m.pagesLogged },
  { key: "library_5", tier: "gold", icon: "library-big", color: "amber", target: 5, unit: "books", measure: (m) => m.booksCompleted },
  { key: "marks_500", tier: "gold", icon: "trophy", color: "violet", target: 500, measure: (m) => m.marks },
  { key: "streak_100", tier: "gold", icon: "crown", color: "rose", target: 100, unit: "days", measure: (m) => m.bestHabitStreak },
  { key: "consistency_90", tier: "gold", icon: "gem", color: "violet", target: 90, unit: "%", measure: (m) => Math.round(m.monthAverage * 100) },
];

export function measure(ctx: AchievementContext): Measures {
  const series = ctx.series ?? scoreSeries(ctx.habits, ctx.logs, ctx.today, 365);
  let run = 0;
  let bestGoodRun = 0;
  let perfectDays = 0;
  let marks = 0;
  for (const s of series) {
    marks += s.completed;
    if (s.score === null) continue;
    if (s.score >= 1) perfectDays++;
    if (s.score >= 0.8) bestGoodRun = Math.max(bestGoodRun, ++run);
    else if (s.date !== ctx.today) run = 0;
  }
  let daysLogged = 0;
  let pagesLogged = 0;
  for (const [date, day] of Object.entries(ctx.logs)) {
    let any = false;
    for (const h of ctx.habits) {
      const log = day[h.id];
      if (!log) continue;
      if (log.value > 0 || log.done.length || log.state) any = true;
      if (habitAt(h, date).visual === "book") pagesLogged += log.value;
    }
    if (any) daysLogged++;
  }
  let bestHabitStreak = 0;
  let bestWaterStreak = 0;
  let bestAvoidanceStreak = 0;
  for (const h of ctx.habits) {
    const s = habitStreak(h, ctx.logs, ctx.today);
    if (s.unit !== "days") continue;
    bestHabitStreak = Math.max(bestHabitStreak, s.best);
    if (h.visual === "water_bottle") bestWaterStreak = Math.max(bestWaterStreak, s.best);
    if (h.type === "avoidance") bestAvoidanceStreak = Math.max(bestAvoidanceStreak, s.best);
  }
  const month = series.slice(-31, -1).filter((s) => s.score !== null);
  const monthAverage = month.length >= 20 ? month.reduce((a, s) => a + (s.score ?? 0), 0) / month.length : 0;
  return { daysLogged, marks, perfectDays, bestGoodRun, bestHabitStreak, bestWaterStreak, bestAvoidanceStreak, pagesLogged, booksCompleted: ctx.booksCompleted, monthAverage };
}

export interface AchievementProgress {
  def: AchievementDef;
  current: number;
  progress: number;
  unlocked: boolean;
  unlockedAt?: string;
}

/** Progress for every achievement; `earned` (from the server) keeps past unlocks unlocked. */
export function evaluateAchievements(ctx: AchievementContext, earned: Record<string, string> = {}): AchievementProgress[] {
  const m = measure(ctx);
  return ACHIEVEMENTS.map((def) => {
    const current = def.measure(m);
    const unlockedAt = earned[def.key];
    const unlocked = !!unlockedAt || current >= def.target;
    return { def, current: Math.min(current, def.target), progress: unlocked ? 1 : Math.min(1, current / def.target), unlocked, unlockedAt };
  });
}
