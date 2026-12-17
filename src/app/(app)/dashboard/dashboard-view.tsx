"use client";

import { CalendarRange, ChartLine } from "lucide-react";
import Link from "next/link";
import { ActivityTimeline } from "@/components/dashboard/activity-timeline";
import { DailyOverview } from "@/components/dashboard/daily-overview";
import { HabitPerformance } from "@/components/dashboard/habit-performance";
import { ActivityHeatmap } from "@/components/dashboard/heatmap";
import { Milestones } from "@/components/dashboard/milestones";
import { MonthlyTrend } from "@/components/dashboard/monthly-trend";
import { StreakList } from "@/components/dashboard/streak-list";
import { WeeklyBars } from "@/components/dashboard/weekly-bars";
import { Skeleton } from "@/components/ui/skeleton";
import { dayMessage, greeting } from "@/components/tracking/today-hero";
import { useAppStore } from "@/lib/client/store";
import { scoreSeries } from "@/lib/domain/scoring";
import { useI18n } from "@/lib/i18n/client";

export function DashboardView() {
  const { ready, state, today, nowMinute } = useAppStore();
  const { t, f } = useI18n();
  if (!ready) return <DashboardSkeleton />;

  const series = scoreSeries(state.habits, state.logs, today, 365);
  const todaySummary = series[series.length - 1];
  const active = state.habits.filter((h) => h.status === "active");

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-royal dark:text-[#7da3ff]">
            {f.date.weekdayLong(today)} · {f.date.dayMonth(today)}
          </p>
          <h1 className="mt-1 font-display text-[28px] font-semibold tracking-tight sm:text-4xl">
            {greeting(t, nowMinute)}, {state.displayName}
          </h1>
          <p className="mt-1 text-sm text-muted">{dayMessage(t, todaySummary.score ?? 0, todaySummary.completed, todaySummary.scheduled)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/summary" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-medium shadow-sm ring-1 ring-line hover:ring-royal/40">
            <CalendarRange size={15} className="text-royal" /> {t.summary.openSummary}
          </Link>
          <Link href="/analytics" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-medium shadow-sm ring-1 ring-line hover:ring-royal/40">
            <ChartLine size={15} className="text-royal" /> {t.dashboard.fullAnalytics}
          </Link>
        </div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <DailyOverview summary={todaySummary} />
        <WeeklyBars series={series} today={today} />
      </div>

      <ActivityHeatmap series={series} today={today} />

      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <MonthlyTrend series={series.slice(0, -1)} />
        <StreakList habits={active} logs={state.logs} today={today} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <HabitPerformance habits={active} logs={state.logs} today={today} />
        <div className="space-y-5">
          <Milestones series={series} habits={state.habits} logs={state.logs} today={today} earned={state.achievements} booksCompleted={state.booksCompleted} />
          <ActivityTimeline habits={active} logs={state.logs} today={today} />
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" aria-busy>
      <Skeleton className="h-20 w-80" />
      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <Skeleton className="h-64 rounded-[22px]" />
        <Skeleton className="h-64 rounded-[22px]" />
      </div>
      <Skeleton className="h-56 rounded-[22px]" />
    </div>
  );
}
