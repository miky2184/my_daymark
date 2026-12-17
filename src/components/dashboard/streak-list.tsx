"use client";

import { Flame } from "lucide-react";
import { HabitIcon } from "@/components/habits/icon";
import { Card, CardHeader } from "@/components/ui/card";
import { addDays, type ISODate } from "@/lib/domain/dates";
import { habitRatio, habitStreak, isScheduled, logFor } from "@/lib/domain/scoring";
import { BRAND_HEX, type DayLogs, type Habit } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";

export function StreakList({ habits, logs, today }: { habits: Habit[]; logs: DayLogs; today: ISODate }) {
  const { t } = useI18n();
  const rows = habits
    .map((h) => ({ h, s: habitStreak(h, logs, today) }))
    .filter((r) => r.s.current > 0)
    .sort((a, b) => b.s.current - a.s.current)
    .slice(0, 6);

  return (
    <Card className="p-5">
      <CardHeader title={t.dashboard.streaksTitle} subtitle={t.dashboard.streaksSubtitle} icon={<span className="grid h-8 w-8 place-items-center rounded-xl bg-ember/12 text-ember"><Flame size={16} /></span>} />
      <ul className="mt-4 space-y-3">
        {rows.map(({ h, s }) => {
          const color = BRAND_HEX[h.color];
          const chain = Array.from({ length: 10 }, (_, i) => addDays(today, i - 9));
          return (
            <li key={h.id} className="flex items-center gap-3">
              <span style={{ color }}><HabitIcon name={h.icon} size={16} strokeWidth={2.2} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between">
                  <p className="truncate text-sm font-medium">{h.name}</p>
                  <p className="font-display text-sm font-semibold tabular-nums">
                    {s.current}
                    <span className="ml-0.5 text-[11px] font-normal text-muted">{s.unit === "weeks" ? t.dashboard.weekUnit(s.current) : t.dashboard.dayUnit(s.current)}</span>
                  </p>
                </div>
                {s.unit === "days" && (
                  <div className="mt-1.5 flex gap-[3px]">
                    {chain.map((d) => {
                      const sched = isScheduled(h, d);
                      const done = sched && habitRatio(h, logFor(logs, d, h.id)) >= 1;
                      return <span key={d} className="h-1.5 flex-1 rounded-full" style={{ background: done ? color : "var(--track)", opacity: sched ? 1 : 0.4 }} />;
                    })}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
