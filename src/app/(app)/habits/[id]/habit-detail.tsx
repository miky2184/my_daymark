"use client";

import { Archive, ArchiveRestore, CalendarRange, Flame, Pause, Pencil, Play, Target, Trash2, Trophy } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Bar, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TooltipBox } from "@/components/dashboard/chart-tooltip";
import { HabitIcon } from "@/components/habits/icon";
import { BackLink } from "@/components/ui/back-link";
import { Card, CardHeader } from "@/components/ui/card";
import { useAppStore } from "@/lib/client/store";
import { addDays, lastNDays, startOfWeek, type ISODate } from "@/lib/domain/dates";
import { completionRate, habitAt, habitRatio, habitStreak, isLive, isScheduled, logFor, periodCount } from "@/lib/domain/scoring";
import { categoryLabel, weekdayDate } from "@/lib/domain/templates";
import { BRAND_HEX, type DayLogs, type Habit } from "@/lib/domain/types";
import { eventLabel } from "@/lib/domain/entries";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { removeHabit, setHabitStatus } from "../actions";

export function HabitDetail() {
  const { id } = useParams<{ id: string }>();
  const { state, today } = useAppStore();
  const { t, f } = useI18n();
  const habit = state.habits.find((h) => h.id === id);
  if (!habit) return <HabitNotFound />;

  const category = state.categories.find((c) => c.id === habit.categoryId);
  const categoryText = category ? categoryLabel(category, t) : (habit.categoryName ?? t.categories.uncategorised);
  const color = BRAND_HEX[habit.color];
  const streak = habitStreak(habit, state.logs, today);
  const streakUnit = streak.unit === "weeks" ? t.habits.detail.streakUnit.weeks : t.habits.detail.streakUnit.days;
  const rate30 = completionRate(habit, state.logs, today, 30);
  const rate90 = completionRate(habit, state.logs, today, 90);
  const total = Object.entries(state.logs).filter(([d, day]) => day[habit.id] && isLive(habit, d) && habitRatio(habitAt(habit, d), day[habit.id]) >= 1).length;

  return (
    <div className="space-y-5">
      <BackLink href="/habits" label={t.habits.title} />

      <header className="card relative overflow-hidden p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-20 blur-3xl" style={{ background: color }} />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-3xl" style={{ background: `${color}1f`, color }}>
              <HabitIcon name={habit.icon} size={26} strokeWidth={2} />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color }}>
                {categoryText} · {t.habitTypes[habit.type].label}
              </p>
              <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{habit.name}</h1>
              {habit.description && <p className="mt-0.5 text-sm text-muted">{habit.description}</p>}
            </div>
          </div>
          <HabitActions habit={habit} />
        </div>
        {habit.status !== "active" && (
          <p className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-amber/12 px-3 py-1 text-xs font-medium text-[#9a6b00] dark:text-amber">
            {habit.status === "paused" ? <Pause size={12} /> : <Archive size={12} />}
            {habit.status === "paused" ? t.habits.detail.pausedNote : t.habits.detail.archivedNote(habit.endDate ? f.date.dayMonth(habit.endDate) : null)}
          </p>
        )}
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Flame size={16} />} color="var(--color-ember)" label={t.habits.detail.currentStreak} value={`${f.int(streak.current)} ${streakUnit}`} />
        <Stat icon={<Trophy size={16} />} color="var(--color-amber)" label={t.habits.detail.bestStreak} value={`${f.int(streak.best)} ${streakUnit}`} />
        <Stat icon={<Target size={16} />} color={color} label={t.habits.detail.last30} value={rate30 === null ? "—" : `${Math.round(rate30 * 100)}%`} sub={rate90 === null ? undefined : t.habits.detail.over90(Math.round(rate90 * 100))} />
        <Stat icon={<CalendarRange size={16} />} color="var(--color-royal)" label={t.habits.detail.daysCompleted} value={f.int(total)} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <ValuesChart habit={habit} logs={state.logs} today={today} />
        <HabitCalendar habit={habit} logs={state.logs} today={today} />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <VersionTimeline habit={habit} />
        <RecentEntries habit={habit} logs={state.logs} today={today} />
      </div>
    </div>
  );
}

function Stat({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string; sub?: string; color: string }) {
  return (
    <Card className="p-4">
      <span className="grid h-8 w-8 place-items-center rounded-xl" style={{ color, background: `color-mix(in oklab, ${color} 14%, transparent)` }}>
        {icon}
      </span>
      <p className="mt-3 font-display text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
      {sub && <p className="mt-0.5 text-[11px] text-subtle">{sub}</p>}
    </Card>
  );
}

function HabitActions({ habit }: { habit: Habit }) {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const act = (a: "pause" | "resume" | "archive" | "unarchive") => start(() => setHabitStatus(habit.id, a));
  const btn = "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition disabled:opacity-50";
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={`/habits/${habit.id}/edit`} className={cn(btn, "bg-royal text-white hover:bg-[#1f57d6]")}>
        <Pencil size={14} /> {t.common.edit}
      </Link>
      {habit.status === "active" && (
        <button disabled={pending} onClick={() => act("pause")} className={cn(btn, "bg-surface-2 hover:bg-surface-3")}>
          <Pause size={14} /> {t.habits.detail.pause}
        </button>
      )}
      {habit.status === "paused" && (
        <button disabled={pending} onClick={() => act("resume")} className={cn(btn, "bg-surface-2 hover:bg-surface-3")}>
          <Play size={14} /> {t.habits.detail.resume}
        </button>
      )}
      {habit.status !== "archived" ? (
        <button disabled={pending} onClick={() => act("archive")} className={cn(btn, "bg-surface-2 hover:bg-surface-3")}>
          <Archive size={14} /> {t.habits.detail.archive}
        </button>
      ) : (
        <button disabled={pending} onClick={() => act("unarchive")} className={cn(btn, "bg-surface-2 hover:bg-surface-3")}>
          <ArchiveRestore size={14} /> {t.habits.detail.restore}
        </button>
      )}
      {confirm ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose/10 py-1 pl-3 pr-1 text-sm text-rose">
          {t.habits.detail.deleteConfirm}
          <button disabled={pending} onClick={() => start(() => removeHabit(habit.id))} className={cn(btn, "h-7 bg-rose px-3 text-white")}>
            {t.common.delete}
          </button>
          <button onClick={() => setConfirm(false)} className={cn(btn, "h-7 px-2 text-rose")}>
            {t.common.cancel}
          </button>
        </span>
      ) : (
        <button onClick={() => setConfirm(true)} aria-label={t.habits.detail.deleteAria} className={cn(btn, "text-muted hover:bg-rose/10 hover:text-rose")}>
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}

/** Daily value vs the target that applied that day — target changes show as a step. */
function ValuesChart({ habit, logs, today }: { habit: Habit; logs: DayLogs; today: ISODate }) {
  const { t, f } = useI18n();
  const color = BRAND_HEX[habit.color];
  const days = lastNDays(today, 30);
  const numeric = ["quantity", "duration", "counter"].includes(habit.type) && !habit.slots?.length;
  const data = days.map((d) => {
    const h = habitAt(habit, d);
    const log = logFor(logs, d, habit.id);
    const live = isLive(habit, d);
    const scheduled = isScheduled(habit, d) || (h.type === "frequency" && live);
    return {
      date: d,
      label: f.date.dayMonthShort(d),
      value: !live ? null : numeric ? log.value : Math.round(habitRatio(h, log, { logs, date: d }) * 100),
      target: !live ? null : numeric ? h.target : 100,
      scheduled,
      unit: numeric ? h.unit : "%",
    };
  });
  return (
    <Card className="p-5">
      <CardHeader
        title={numeric ? (habit.unit ? t.habits.chart.dailyValue(habit.unit) : t.habits.chart.dailyValueFallback) : t.habits.chart.dailyCompletion}
        subtitle={t.habits.chart.subtitle}
      />
      <div className="mt-4 h-60">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={6} tick={{ fill: "var(--subtle)", fontSize: 11 }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--subtle)", fontSize: 10 }} width={44} />
            <Tooltip
              cursor={{ fill: "var(--surface-2)", radius: 6 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof data)[number];
                return (
                  <TooltipBox
                    title={f.cap(f.date.full(d.date))}
                    rows={
                      d.value === null
                        ? [{ label: t.habits.chart.notActive, value: "—" }]
                        : [
                            { label: t.habits.chart.logged, value: `${f.number(d.value)} ${d.unit}`.trim(), color },
                            { label: t.habits.chart.target, value: `${f.number(d.target ?? 0)} ${d.unit}`.trim() },
                            ...(d.scheduled ? [] : [{ label: t.habits.chart.restDay, value: t.habits.chart.notCounted }]),
                          ]
                    }
                  />
                );
              }}
            />
            <Bar dataKey="value" radius={[5, 5, 5, 5]} maxBarSize={16} fill={color} />
            <Line type="stepAfter" dataKey="target" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} activeDot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function HabitCalendar({ habit, logs, today }: { habit: Habit; logs: DayLogs; today: ISODate }) {
  const { t, f } = useI18n();
  const color = BRAND_HEX[habit.color];
  const start = startOfWeek(addDays(today, -7 * 15));
  const weeks = Array.from({ length: 16 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
  return (
    <Card className="p-5">
      <CardHeader title={t.habits.calendar.title} subtitle={habit.type === "frequency" ? t.habits.calendar.frequencySubtitle(habit.target) : t.habits.calendar.subtitle} />
      <div className="mt-4 flex gap-[5px] overflow-x-auto">
        {weeks.map((week) => {
          const met = habit.type === "frequency" && periodCount(habit, logs, week[0]) >= habitAt(habit, week[0]).target;
          return (
            <div key={week[0]} className={cn("flex flex-col gap-[5px] rounded-md", met && "outline outline-2 outline-offset-1")} style={met ? { outlineColor: `${color}88` } : undefined}>
              {week.map((d) => {
                if (d > today) return <span key={d} className="h-[18px] w-[18px]" />;
                const live = isLive(habit, d);
                const sched = isScheduled(habit, d) || (habit.type === "frequency" && live);
                const h = habitAt(habit, d);
                const r = live ? (h.type === "frequency" ? (logFor(logs, d, habit.id).value >= 1 ? 1 : 0) : habitRatio(h, logFor(logs, d, habit.id))) : 0;
                const violated = logFor(logs, d, habit.id).state === "violated";
                return (
                  <span
                    key={d}
                    title={`${f.cap(f.date.full(d))} · ${!live ? t.habits.calendar.notActive : violated ? t.habits.calendar.slip : `${Math.round(r * 100)}%`}`}
                    className="h-[18px] w-[18px] rounded-[5px]"
                    style={{
                      background: !live ? "transparent" : violated ? "var(--color-rose)" : r > 0 ? color : "var(--track)",
                      opacity: !live ? 1 : violated ? 0.9 : r > 0 ? 0.25 + r * 0.75 : sched ? 1 : 0.4,
                      border: !live ? "1px dashed var(--line-strong)" : undefined,
                    }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function VersionTimeline({ habit }: { habit: Habit }) {
  const { t, f } = useI18n();
  const versions = [...(habit.versions ?? [])].reverse();
  const color = BRAND_HEX[habit.color];
  return (
    <Card className="p-5">
      <CardHeader title={t.habits.versions.title} subtitle={t.habits.versions.subtitle} />
      <ol className="mt-4 space-y-3">
        {versions.map((v, i) => (
          <li key={v.id ?? v.effectiveFrom} className="flex items-start gap-3">
            <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: i === 0 ? color : "var(--line-strong)" }} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {v.type === "boolean" || v.type === "avoidance"
                  ? t.habitTypes[v.type].label
                  : v.type === "checklist"
                    ? t.habits.routineOf(v.slots?.length ?? 0)
                    : v.type === "frequency"
                      ? t.habits.timesPerWeek(v.target)
                      : `${f.number(v.target)} ${v.unit}`.trim()}
                {v.weekdays?.length ? <span className="text-muted"> · {v.weekdays.map((d) => f.date.weekdayShort(weekdayDate(d))).join(", ")}</span> : null}
              </p>
              <p className="text-xs text-muted">
                {t.habits.versions.range(f.date.full(v.effectiveFrom), v.effectiveTo ? f.date.dayMonth(v.effectiveTo) : null)}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function RecentEntries({ habit, logs, today }: { habit: Habit; logs: DayLogs; today: ISODate }) {
  const { t, f } = useI18n();
  const items = lastNDays(today, 14)
    .reverse()
    .flatMap((d) => [...(logs[d]?.[habit.id]?.events ?? [])].reverse().map((e) => ({ ...e, date: d })))
    .slice(0, 10);
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return (
    <Card className="p-5">
      <CardHeader title={t.habits.recent.title} subtitle={t.habits.recent.subtitle} />
      {items.length === 0 ? (
        <p className="mt-6 text-sm text-muted">{t.habits.recent.empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {items.map((e) => (
            <li key={e.id} className="flex items-center justify-between py-2 text-sm">
              <span>{eventLabel(habitAt(habit, e.date), e, t, f)}</span>
              <span className="text-xs tabular-nums text-subtle">
                {f.relativeDay(e.date, today)} · {hhmm(e.minute)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function HabitNotFound() {
  const { t } = useI18n();
  return (
    <div className="card mx-auto mt-6 max-w-md p-10 text-center">
      <h1 className="font-display text-xl font-semibold">{t.habits.notFound.title}</h1>
      <p className="mt-1 text-sm text-muted">{t.habits.notFound.body}</p>
      <Link href="/habits" className="mt-5 inline-flex rounded-full bg-surface-2 px-4 py-2 text-sm font-medium">
        {t.habits.notFound.back}
      </Link>
    </div>
  );
}

