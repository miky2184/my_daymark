"use client";

import { ArrowDownRight, ArrowUpRight, CalendarCheck, Flame, Gauge, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AchievementBadge, achievementText, progressLabel } from "@/components/achievements/badge";
import { HabitIcon } from "@/components/habits/icon";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppStore } from "@/lib/client/store";
import { evaluateAchievements } from "@/lib/domain/achievements";
import { habitRows, periodStats, personalRecords, weekdayProfile, type HabitRow } from "@/lib/domain/analytics";
import { addDays } from "@/lib/domain/dates";
import { categoryLabel } from "@/lib/domain/templates";
import { isLive, scoreSeries } from "@/lib/domain/scoring";
import { BRAND_HEX } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { clamp, cn, pct } from "@/lib/utils";
import { Sparkbars, TrendChart, WeekdayChart } from "./charts";

type Range = "30" | "90" | "365";
const RANGES: Range[] = ["30", "90", "365"];

/** Locale-aware percent for a 0..1 ratio, e.g. "85%" / "85%". */
function usePercent() {
  const { f } = useI18n();
  return (ratio: number) => f.number(clamp(ratio), { style: "percent" });
}

export function AnalyticsView() {
  const { t, f } = useI18n();
  const a = t.analytics;
  const pc = usePercent();
  const { ready, state, today } = useAppStore();
  const [range, setRange] = useState<Range>("30");
  if (!ready) return <Skeleton className="h-96 rounded-[22px]" />;

  const days = Number(range);
  // Completed days only: today is still in progress.
  const full = scoreSeries(state.habits, state.logs, today, Math.min(2 * days, 400) + 1);
  const yesterday = addDays(today, -1);
  const current = full.slice(-days - 1, -1);
  const previous = full.slice(Math.max(0, full.length - 2 * days - 1), -days - 1);
  const cur = periodStats(current);
  const prev = periodStats(previous);
  const comparable = previous.length >= days && prev.activeDays >= days * 0.5;

  const live = state.habits.filter((h) => isLive(h, yesterday) || isLive(h, today));
  const rows = habitRows(live, state.logs, today, days, addDays(today, -days), current).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
  const year = scoreSeries(state.habits, state.logs, today, 365);
  const records = personalRecords(state.habits, state.logs, today, year);
  const achievements = evaluateAchievements({ habits: state.habits, logs: state.logs, today, booksCompleted: state.booksCompleted, series: year }, state.achievements);
  const unlocked = achievements.filter((a) => a.unlocked).length;

  const categories = state.categories
    .map((c) => {
      const rs = rows.filter((r) => r.habit.categoryId === c.id && r.rate !== null);
      return { c, rate: rs.length ? rs.reduce((a, r) => a + (r.rate ?? 0), 0) / rs.length : null, n: rs.length };
    })
    .filter((x) => x.rate !== null)
    .sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{a.title}</h1>
          <p className="mt-1 text-sm text-muted">{a.subtitle(a.range[range])}</p>
        </div>
        <Segmented<Range>
          size="md"
          value={range}
          onChange={setRange}
          options={RANGES.map((r) => ({ value: r, label: a.rangeShort[r] }))}
        />
      </header>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi Icon={Gauge} color="royal" label={a.kpi.averageCompletion} value={cur.average === null ? "—" : pc(cur.average)} delta={comparable && cur.average !== null && prev.average !== null ? Math.round((cur.average - prev.average) * 100) : null} unit={a.units.points} />
        <Kpi Icon={CalendarCheck} color="lime" label={a.kpi.perfectDays} value={f.int(cur.perfectDays)} delta={comparable ? cur.perfectDays - prev.perfectDays : null} />
        <Kpi Icon={Trophy} color="violet" label={a.kpi.habitDays} value={f.int(cur.marks)} delta={comparable ? cur.marks - prev.marks : null} />
        <Kpi Icon={Flame} color="ember" label={a.kpi.longestRun} value={`${f.int(cur.bestRun)} ${a.units.days}`} delta={comparable ? cur.bestRun - prev.bestRun : null} unit={a.units.days} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="p-5">
          <CardHeader title={a.trend.title} subtitle={range === "365" ? a.trend.weeklySubtitle : a.trend.dailySubtitle} />
          <div className="mt-4">
            <TrendChart series={current} weekly={range === "365"} />
          </div>
          {range !== "365" && (
            <div className="mt-2 flex gap-4 text-[11px] text-muted">
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-royal" /> {a.trend.dayScore}</span>
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded border-t-2 border-dashed border-violet" /> {a.trend.sevenDayAverage}</span>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <CardHeader title={a.weekday.title} subtitle={a.weekday.subtitle} />
          <div className="mt-4">
            <WeekdayChart profile={weekdayProfile(current)} />
          </div>
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <CardHeader title={a.byHabit.title} subtitle={a.byHabit.subtitle(a.range[range], comparable)} />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-[0.08em] text-subtle">
                <th className="pb-2 font-semibold">{a.byHabit.habit}</th>
                <th className="pb-2 font-semibold">{a.byHabit.completion}</th>
                <th className="pb-2 text-right font-semibold">{a.byHabit.change}</th>
                <th className="pb-2 text-right font-semibold">{a.byHabit.streak}</th>
                <th className="pb-2 text-right font-semibold">{a.byHabit.best}</th>
                <th className="pb-2 pl-6 font-semibold">{a.byHabit.weeks}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <HabitTableRow key={r.habit.id} row={r} comparable={comparable} />
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <CardHeader title={a.byCategory.title} subtitle={a.byCategory.subtitle} />
          <ul className="mt-4 space-y-3">
            {categories.map(({ c, rate, n }) => (
              <li key={c.id}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">
                    {categoryLabel(c, t)} <span className="text-xs font-normal text-subtle">· {t.common.habitsCount(n)}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{pc(rate ?? 0)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--track)]">
                  <div className="h-full rounded-full" style={{ width: pct(rate ?? 0), background: BRAND_HEX[c.color] }} />
                </div>
              </li>
            ))}
            {!categories.length && <li className="text-sm text-muted">{a.byCategory.empty}</li>}
          </ul>
        </Card>

        <Card className="p-5">
          <CardHeader title={a.records.title} subtitle={a.records.subtitle} />
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <Record label={a.records.longestStreak} value={records.bestStreak ? t.common.days(records.bestStreak.days) : "—"} hint={records.bestStreak?.habit.name} />
            <Record label={a.records.bestWeek} value={records.bestWeek ? pc(records.bestWeek.average) : "—"} hint={records.bestWeek ? a.trend.weekOf(f.date.dayMonthShort(records.bestWeek.week)) : undefined} />
            <Record label={a.records.mostConsistent} value={records.mostConsistent ? pc(records.mostConsistent.rate) : "—"} hint={records.mostConsistent ? `${records.mostConsistent.habit.name} · ${t.common.days(90)}` : undefined} />
            <Record label={a.records.busiestDay} value={records.bestDayCount ? a.records.marks(f.int(records.bestDayCount.completed)) : "—"} hint={records.bestDayCount ? f.date.dayMonth(records.bestDayCount.date) : undefined} />
          </dl>
        </Card>
      </div>

      <Card id="achievements" className="scroll-mt-24 p-5 sm:p-6">
        <CardHeader title={a.achievements.title} subtitle={a.achievements.subtitle(unlocked, achievements.length)} />
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {achievements
            .slice()
            .sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.progress - a.progress)
            .map((ach) => (
              <li key={ach.def.key} className={cn("flex items-center gap-3 rounded-2xl p-3", ach.unlocked ? "bg-surface-2/70" : "border border-dashed border-line-strong")}>
                <AchievementBadge a={ach} size={52} />
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {achievementText(ach.def.key, t).name}
                    <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">{a.achievements.tier[ach.def.tier]}</span>
                  </p>
                  <p className="text-xs text-muted">{achievementText(ach.def.key, t).description}</p>
                  <p className="mt-0.5 text-[11px] text-subtle">{ach.unlocked && ach.unlockedAt ? a.achievements.unlockedOn(f.date.dayMonth(ach.unlockedAt.slice(0, 10))) : progressLabel(ach, t, f)}</p>
                </div>
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}

export function Kpi({ Icon, color, label, value, delta, unit = "" }: { Icon: LucideIcon; color: string; label: string; value: string; delta: number | null; unit?: string }) {
  const { t, f } = useI18n();
  const c = `var(--color-${color})`;
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${c} 14%, transparent)`, color: c }}>
          <Icon size={17} />
        </span>
        {delta !== null && delta !== 0 && (
          <span title={t.analytics.kpi.vsPrevious} className={cn("inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold", delta > 0 ? "bg-lime/15 text-[#4f7f08] dark:text-lime" : "bg-surface-2 text-muted")}>
            {delta > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
            {f.number(delta, { signDisplay: "exceptZero" })}
            {unit && ` ${unit}`}
          </span>
        )}
      </div>
      <p className="mt-3 font-display text-2xl font-semibold leading-none tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </Card>
  );
}

function HabitTableRow({ row, comparable }: { row: HabitRow; comparable: boolean }) {
  const { t, f } = useI18n();
  const a = t.analytics;
  const pc = usePercent();
  const unit = row.unit === "weeks" ? a.units.weeks : a.units.days;
  const color = BRAND_HEX[row.habit.color];
  const delta = comparable && row.rate !== null && row.previous !== null ? Math.round((row.rate - row.previous) * 100) : null;
  return (
    <tr>
      <td className="py-2.5 pr-3">
        <Link href={`/habits/${row.habit.id}`} className="flex items-center gap-2.5 hover:underline">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${color}1f`, color }}>
            <HabitIcon name={row.habit.icon} size={15} />
          </span>
          <span className="font-medium">{row.habit.name}</span>
        </Link>
      </td>
      <td className="py-2.5 pr-3">
        <div className="flex items-center gap-2.5">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--track)]">
            <div className="h-full rounded-full" style={{ width: pct(row.rate ?? 0), background: color }} />
          </div>
          <span className="w-10 font-semibold tabular-nums">{row.rate === null ? "—" : pc(row.rate)}</span>
        </div>
      </td>
      <td className={cn("py-2.5 text-right tabular-nums", delta === null || delta === 0 ? "text-subtle" : delta > 0 ? "font-semibold text-[#4f7f08] dark:text-lime" : "text-muted")}>
        {delta === null ? "—" : `${f.number(delta, { signDisplay: "exceptZero" })} ${a.units.points}`}
      </td>
      <td className="py-2.5 text-right tabular-nums">
        {f.int(row.current)} {unit}
      </td>
      <td className="py-2.5 text-right tabular-nums text-muted">
        {f.int(row.best)} {unit}
      </td>
      <td className="py-2.5 pl-6">
        <span title={a.byHabit.weeklyBarsTitle}>
          <Sparkbars values={row.weeks} color={color} />
        </span>
      </td>
    </tr>
  );
}

function Record({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl bg-surface-2/70 p-3.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 font-display text-xl font-semibold leading-none">{value}</dd>
      {hint && <dd className="mt-1 truncate text-[11px] text-subtle">{hint}</dd>}
    </div>
  );
}
