"use client";

import { Flame, Trophy, TrendingUp } from "lucide-react";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { dayStreak, scoreSeries } from "@/lib/domain/scoring";
import { useAppStore } from "@/lib/client/store";
import type { DaySummary } from "@/lib/domain/scoring";
import { useI18n } from "@/lib/i18n/client";
import type { Messages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

export function greeting(t: Messages, minute: number) {
  const g = t.today.greeting;
  if (minute < 5 * 60) return g.stillUp;
  if (minute < 12 * 60) return g.morning;
  if (minute < 18 * 60) return g.afternoon;
  return g.evening;
}

/** Calm, encouraging copy. Never punitive (ARCHITECTURE.md §1.4). */
export function dayMessage(t: Messages, score: number, completed: number, total: number) {
  const m = t.today.dayMessage;
  if (total === 0) return m.quiet;
  if (score >= 1) return m.complete;
  if (score >= 0.75) return m.almost(total - completed);
  if (score >= 0.4) return m.momentum;
  if (score > 0) return m.started;
  return m.fresh;
}

export function TodayHero({ summary }: { summary: DaySummary }) {
  const { today, selected, nowMinute, state, setSelected } = useAppStore();
  const { t, f } = useI18n();
  const isToday = selected === today;
  const score = summary.score ?? 0;
  const complete = score >= 1;
  const series = scoreSeries(state.habits, state.logs, today, 120);
  const week = series.slice(-7).filter((s) => s.score !== null);
  const weekAvg = week.reduce((a, s) => a + (s.score ?? 0), 0) / Math.max(1, week.length);
  const perfect = series.slice(-30).filter((s) => (s.score ?? 0) >= 1).length;

  return (
    <section className="card relative overflow-hidden p-5 sm:p-7">
      {/* soft brand glow */}
      <div className="daymark-gradient pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-[0.13] blur-3xl" />
      <div className="relative flex items-center gap-5 sm:gap-8">
        <ProgressRing ratio={score} size={124} stroke={12}>
          <div>
            <p className="font-display text-[30px] font-semibold leading-none tabular-nums">{Math.round(score * 100)}<span className="text-base text-subtle">%</span></p>
            <p className="mt-1 text-[11px] text-muted">{t.today.doneOf(summary.completed, summary.scheduled)}</p>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-royal dark:text-[#7da3ff]">
            {isToday ? f.date.weekdayLong(selected) : f.relativeDay(selected, today)}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-[32px]">
            {isToday ? `${greeting(t, nowMinute)}, ${state.displayName}` : f.cap(f.date.full(selected))}
          </h1>
          <p className={cn("mt-1.5 text-sm text-muted", complete && "text-gradient font-semibold")}>
            {isToday ? dayMessage(t, score, summary.completed, summary.scheduled) : t.today.editingPast}
          </p>
          {!isToday && (
            <button onClick={() => setSelected(today)} className="mt-3 text-xs font-semibold text-royal hover:underline">
              {t.today.backToToday}
            </button>
          )}
        </div>
        <dl className="hidden shrink-0 gap-2 xl:grid">
          <HeroStat icon={<Flame size={15} />} color="var(--color-ember)" label={t.today.goodDayStreak} value={t.common.days(dayStreak(series))} />
          <HeroStat icon={<TrendingUp size={15} />} color="var(--color-royal)" label={t.today.weekAverage} value={`${Math.round(weekAvg * 100)}%`} />
          <HeroStat icon={<Trophy size={15} />} color="var(--color-amber)" label={t.today.perfectDays30} value={f.int(perfect)} />
        </dl>
      </div>
    </section>
  );
}

function HeroStat({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="flex w-56 items-center gap-3 rounded-2xl bg-surface-2/70 px-3.5 py-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-xl" style={{ color, background: `color-mix(in oklab, ${color} 14%, transparent)` }}>
        {icon}
      </span>
      <div className="leading-tight">
        <dt className="text-[11px] text-muted">{label}</dt>
        <dd className="font-display text-[15px] font-semibold tabular-nums">{value}</dd>
      </div>
    </div>
  );
}
