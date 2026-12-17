"use client";

import { DayStrip } from "@/components/tracking/day-strip";
import { HabitCard } from "@/components/tracking/habit-card";
import { TodayHero } from "@/components/tracking/today-hero";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppStore } from "@/lib/client/store";
import { useI18n } from "@/lib/i18n/client";
import { habitAt, isLive, isScheduled, logFor, summarizeDay } from "@/lib/domain/scoring";

export function TodayView() {
  const { ready, state, selected } = useAppStore();
  const { t } = useI18n();
  if (!ready) return <TodaySkeleton />;

  const summary = summarizeDay(state.habits, state.logs, selected);
  const live = state.habits.filter((h) => isLive(h, selected)).map((h) => habitAt(h, selected));
  const daily = live.filter((h) => h.type !== "frequency");
  const weekly = live.filter((h) => h.type === "frequency");
  const ratioOf = (id: string) => summary.perHabit.find((p) => p.habit.id === id)?.ratio ?? 0;

  return (
    <div className="space-y-6">
      <TodayHero summary={summary} />
      <DayStrip />

      <section>
        <SectionTitle title={t.today.dailyMarks} meta={t.today.completeOf(summary.perHabit.filter((p) => p.habit.type !== "frequency" && p.ratio >= 1).length, daily.length)} />
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {daily.map((h, i) => (
            <HabitCard key={h.id} habit={h} log={logFor(state.logs, selected, h.id)} ratio={ratioOf(h.id)} date={selected} scheduled={isScheduled(h, selected)} index={i} />
          ))}
        </div>
      </section>

      {weekly.length > 0 && (
        <section>
          <SectionTitle title={t.today.thisWeek} meta={t.today.weeklyNote} />
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {weekly.map((h, i) => (
              <HabitCard key={h.id} habit={h} log={logFor(state.logs, selected, h.id)} ratio={ratioOf(h.id)} date={selected} scheduled index={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function SectionTitle({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
      <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
      {meta && <span className="text-xs text-muted">{meta}</span>}
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-40 rounded-[22px]" />
      <div className="flex gap-2">
        {Array.from({ length: 10 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-[52px] rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-64 rounded-[22px]" />
        ))}
      </div>
    </div>
  );
}
