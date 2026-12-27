"use client";

import { Archive, ChevronRight, Flame, Pause, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { HabitsGoalsTabs } from "@/components/goals/goal-ui";
import { HabitIcon } from "@/components/habits/icon";
import { Segmented } from "@/components/ui/segmented";
import { useAppStore } from "@/lib/client/store";
import { completionRate, habitStreak } from "@/lib/domain/scoring";
import { categoryLabel, weekdayDate } from "@/lib/domain/templates";
import { BRAND_HEX, type Habit, type HabitStatus } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import type { Format } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

export function HabitsView() {
  const { state, today } = useAppStore();
  const { t } = useI18n();
  const [status, setStatus] = useState<HabitStatus>("active");
  const counts = { active: 0, paused: 0, archived: 0 } as Record<HabitStatus, number>;
  for (const h of state.habits) counts[h.status]++;
  const list = state.habits.filter((h) => h.status === status);

  // Group by category, in category order; uncategorised last.
  const groups = [...state.categories.map((c) => ({ id: c.id, name: categoryLabel(c, t), color: c.color, icon: c.icon })), { id: "", name: t.categories.uncategorised, color: "royal" as const, icon: "Sparkles" }]
    .map((c) => ({ ...c, habits: list.filter((h) => (h.categoryId || "") === c.id) }))
    .filter((g) => g.habits.length);

  return (
    <div className="space-y-6">
      <HabitsGoalsTabs current="habits" />
      <header className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.habits.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.habits.subtitle}</p>
        </div>
        <Link href="/habits/new" className="inline-flex h-11 items-center gap-1.5 rounded-full bg-royal px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgb(36_99_235/0.8)] transition hover:bg-[#1f57d6]">
          <Plus size={17} strokeWidth={2.5} /> {t.habits.newHabit}
        </Link>
      </header>

      <Segmented
        size="md"
        value={status}
        onChange={setStatus}
        options={[
          { value: "active", label: t.habits.statusCount(t.habits.status.active, counts.active) },
          { value: "paused", label: t.habits.statusCount(t.habits.status.paused, counts.paused) },
          { value: "archived", label: t.habits.statusCount(t.habits.status.archived, counts.archived) },
        ]}
      />

      {groups.length === 0 ? (
        <EmptyState status={status} />
      ) : (
        groups.map((g) => (
          <section key={g.id || "none"}>
            <h2 className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: BRAND_HEX[g.color] }} />
              {g.name}
            </h2>
            <ul className="card divide-y divide-line overflow-hidden">
              {g.habits.map((h) => (
                <HabitRow key={h.id} habit={h} rate={completionRate(h, state.logs, today, 30)} streak={habitStreak(h, state.logs, today)} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function scheduleText(h: Habit, t: Messages, f: Format) {
  if (h.type === "frequency") return t.habits.timesPerWeek(h.target);
  if (h.weekdays?.length && h.weekdays.length < 7) return h.weekdays.map((d) => f.date.weekdayShort(weekdayDate(d))).join(" · ");
  return t.habits.everyDay;
}

function targetText(h: Habit, t: Messages, f: Format) {
  if (h.type === "boolean" || h.type === "avoidance") return t.habitTypes[h.type].label;
  if (h.type === "checklist") return t.habits.stepsCount(h.slots?.length ?? 0);
  return `${f.number(h.target)} ${h.unit}`.trim();
}

function HabitRow({ habit: h, rate, streak }: { habit: Habit; rate: number | null; streak: { current: number; unit: string } }) {
  const { t, f } = useI18n();
  const color = BRAND_HEX[h.color];
  return (
    <li>
      <Link href={`/habits/${h.id}`} className="group flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-surface-2/60 sm:px-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: `${color}1c`, color }}>
          <HabitIcon name={h.icon} size={20} strokeWidth={2.1} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate font-medium">
            {h.name}
            {h.status === "paused" && <Pause size={13} className="text-amber" />}
            {h.status === "archived" && <Archive size={13} className="text-subtle" />}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            {targetText(h, t, f)} · {scheduleText(h, t, f)}
          </p>
        </div>
        <div className="hidden w-32 sm:block">
          <div className="h-1.5 overflow-hidden rounded-full bg-track">
            <div className="h-full rounded-full" style={{ width: `${(rate ?? 0) * 100}%`, background: color }} />
          </div>
          <p className="mt-1 text-[11px] text-subtle">{rate === null ? t.habits.noDataYet : t.habits.last30Rate(Math.round(rate * 100))}</p>
        </div>
        <span className={cn("flex w-14 items-center justify-end gap-1 text-sm font-semibold tabular-nums", streak.current ? "text-text" : "text-subtle")}>
          <Flame size={14} className={streak.current ? "text-ember" : ""} />
          {streak.current}
          <span className="text-[11px] font-normal text-muted">{streak.unit === "weeks" ? t.habits.streakAbbr.weeks : t.habits.streakAbbr.days}</span>
        </span>
        <ChevronRight size={16} className="text-subtle transition group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

function EmptyState({ status }: { status: HabitStatus }) {
  const { t } = useI18n();
  const copy = { ...t.habits.empty[status], cta: status === "active" };
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      <div className="daymark-gradient mb-5 h-14 w-14 rounded-3xl opacity-90" />
      <h2 className="font-display text-xl font-semibold">{copy.title}</h2>
      <p className="mt-1 max-w-sm text-sm text-muted">{copy.body}</p>
      {copy.cta && (
        <Link href="/habits/new" className="mt-6 inline-flex h-10 items-center gap-1.5 rounded-full bg-royal px-4 text-sm font-semibold text-white">
          <Plus size={16} /> {t.habits.createHabit}
        </Link>
      )}
    </div>
  );
}
