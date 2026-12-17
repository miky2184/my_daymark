"use client";

import { Flame, TrendingDown, TrendingUp } from "lucide-react";
import { HabitIcon } from "@/components/habits/icon";
import { Card, CardHeader } from "@/components/ui/card";
import type { ISODate } from "@/lib/domain/dates";
import { completionRate, habitStreak } from "@/lib/domain/scoring";
import { BRAND_HEX, type DayLogs, type Habit } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function HabitPerformance({ habits, logs, today }: { habits: Habit[]; logs: DayLogs; today: ISODate }) {
  const { t } = useI18n();
  const rows = habits
    .map((h) => ({ h, rate: completionRate(h, logs, today, 30) ?? 0, streak: habitStreak(h, logs, today) }))
    .sort((a, b) => b.rate - a.rate);
  const best = rows[0]?.h.id;
  const worst = rows[rows.length - 1]?.h.id;

  return (
    <Card className="p-5">
      <CardHeader title={t.dashboard.performanceTitle} subtitle={t.dashboard.performanceSubtitle} />
      <ul className="mt-4 divide-y divide-line">
        {rows.map(({ h, rate, streak }) => {
          const color = BRAND_HEX[h.color];
          return (
            <li key={h.id} className="flex items-center gap-3 py-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ background: `${color}1c`, color }}>
                <HabitIcon name={h.icon} size={15} strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{h.name}</p>
                  {h.id === best && <Tag className="bg-lime/15 text-[#4f7f08] dark:text-lime"><TrendingUp size={11} /> {t.dashboard.mostConsistent}</Tag>}
                  {h.id === worst && <Tag className="bg-amber/15 text-[#a06f00] dark:text-amber"><TrendingDown size={11} /> {t.dashboard.needsCare}</Tag>}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-track">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${rate * 100}%`, background: color }} />
                </div>
              </div>
              <div className="w-14 text-right">
                <p className="font-display text-sm font-semibold tabular-nums">{Math.round(rate * 100)}%</p>
                <p className="flex items-center justify-end gap-0.5 text-[10.5px] text-muted" title={t.dashboard.bestStreak}>
                  <Flame size={10} /> {streak.best}
                  {streak.unit === "weeks" ? t.dashboard.weeksShort : t.dashboard.daysShort}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Tag({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("hidden shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold sm:inline-flex", className)}>{children}</span>;
}
