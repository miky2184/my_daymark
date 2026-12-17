"use client";

import { HabitIcon } from "@/components/habits/icon";
import { Card, CardHeader } from "@/components/ui/card";
import { addDays, type ISODate } from "@/lib/domain/dates";
import { eventLabel } from "@/lib/domain/entries";
import { habitAt } from "@/lib/domain/scoring";
import { BRAND_HEX, type DayLogs, type Habit } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";

function hhmm(m: number) {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function ActivityTimeline({ habits, logs, today }: { habits: Habit[]; logs: DayLogs; today: ISODate }) {
  const { t, f } = useI18n();
  const byId = new Map(habits.map((h) => [h.id, h]));
  const items = [today, addDays(today, -1)]
    .flatMap((d) => Object.values(logs[d] ?? {}).flatMap((l) => l.events.map((e) => ({ ...e, date: d }))))
    .sort((a, b) => (a.date === b.date ? b.minute - a.minute : a.date < b.date ? 1 : -1))
    .slice(0, 8);

  return (
    <Card className="p-5">
      <CardHeader title={t.dashboard.activityTitle} subtitle={t.dashboard.activitySubtitle} />
      {items.length === 0 ? (
        <p className="mt-6 text-center text-sm text-muted">{t.dashboard.activityEmpty}</p>
      ) : (
        <ol className="relative mt-4 space-y-3.5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-line-strong">
          {items.map((e) => {
            const h = byId.get(e.habitId);
            if (!h) return null;
            const color = BRAND_HEX[h.color];
            return (
              <li key={e.id + e.date} className="relative flex items-center gap-3">
                <span className="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-surface" style={{ background: `color-mix(in oklab, ${color} 16%, var(--surface))`, color }}>
                  <HabitIcon name={h.icon} size={14} strokeWidth={2.3} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px]">
                    <span className="font-semibold">{h.name}</span> <span className="text-muted">· {eventLabel(habitAt(h, e.date), e, t, f)}</span>
                  </p>
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-subtle">
                  {e.date === today ? hhmm(e.minute) : f.cap(f.relativeDay(e.date, today))}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
