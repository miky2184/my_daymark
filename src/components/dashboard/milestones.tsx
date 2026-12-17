"use client";

import Link from "next/link";
import { AchievementBadge, achievementText, progressLabel } from "@/components/achievements/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { evaluateAchievements } from "@/lib/domain/achievements";
import type { ISODate } from "@/lib/domain/dates";
import type { DaySummary } from "@/lib/domain/scoring";
import type { DayLogs, Habit } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";

/** The next milestones within reach, plus the latest unlock. Full list lives in Analytics. */
export function Milestones({
  series,
  habits,
  logs,
  today,
  earned,
  booksCompleted,
}: {
  series: DaySummary[];
  habits: Habit[];
  logs: DayLogs;
  today: ISODate;
  earned: Record<string, string>;
  booksCompleted: number;
}) {
  const { t, f } = useI18n();
  const all = evaluateAchievements({ habits, logs, today, booksCompleted, series }, earned);
  const unlocked = all.filter((a) => a.unlocked).sort((a, b) => (b.unlockedAt ?? "").localeCompare(a.unlockedAt ?? ""));
  const next = all.filter((a) => !a.unlocked).sort((a, b) => b.progress - a.progress);
  const items = [...unlocked.slice(0, next.length >= 4 ? 1 : 5 - Math.min(4, next.length)), ...next.slice(0, 4)].slice(0, 5);

  return (
    <Card className="p-5">
      <CardHeader
        title={t.dashboard.milestonesTitle}
        subtitle={t.dashboard.unlockedOf(unlocked.length, all.length)}
        action={
          <Link href="/analytics#achievements" className="text-xs font-medium text-royal hover:underline">
            {t.common.seeAll}
          </Link>
        }
      />
      <ul className="mt-4 grid grid-cols-5 gap-2">
        {items.map((a) => {
          const text = achievementText(a.def.key, t);
          return (
          <li key={a.def.key} className="flex flex-col items-center text-center" title={`${text.description} · ${progressLabel(a, t, f)}`}>
            <AchievementBadge a={a} />
            <span className={a.unlocked ? "mt-2 text-[11px] font-semibold leading-tight" : "mt-2 text-[11px] font-semibold leading-tight text-muted"}>{text.name}</span>
            <span className="mt-0.5 hidden text-[10px] leading-tight text-subtle sm:block">{a.unlocked ? t.achievements.unlocked : `${Math.round(a.progress * 100)}%`}</span>
          </li>
          );
        })}
      </ul>
    </Card>
  );
}
