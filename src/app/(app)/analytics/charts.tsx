"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TooltipBox } from "@/components/dashboard/chart-tooltip";
import { weeklyAverages, type WeekdayAverage } from "@/lib/domain/analytics";
import type { DaySummary } from "@/lib/domain/scoring";
import { useI18n } from "@/lib/i18n/client";

const AXIS = { fill: "var(--subtle)", fontSize: 11 };

/** Completion over the period: daily score + 7-day average, or weekly averages for a year. */
export function TrendChart({ series, weekly }: { series: DaySummary[]; weekly: boolean }) {
  const { t, f } = useI18n();
  const a = t.analytics.trend;
  const percent = (v: number) => f.number(v / 100, { style: "percent" });
  const data = weekly
    ? weeklyAverages(series).map((w) => ({ key: w.week, label: f.date.dayMonthShort(w.week), title: a.weekOf(f.date.dayMonthShort(w.week)), score: w.average === null ? null : Math.round(w.average * 100), avg: null as number | null }))
    : series.map((s, i) => {
        const win = series.slice(Math.max(0, i - 6), i + 1).filter((x) => x.score !== null);
        const avg = win.length ? Math.round((win.reduce((a, x) => a + (x.score ?? 0), 0) / win.length) * 100) : null;
        return { key: s.date, label: f.date.dayMonthShort(s.date), title: f.cap(f.date.full(s.date)), score: s.score === null ? null : Math.round(s.score * 100), avg };
      });
  const interval = Math.max(0, Math.ceil(data.length / 7) - 1);
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id="an-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-royal)" stopOpacity={0.24} />
              <stop offset="100%" stopColor="var(--color-royal)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval={interval} tick={AXIS} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => percent(Number(v))} tickLine={false} axisLine={false} tick={{ ...AXIS, fontSize: 10 }} />
          <Tooltip
            cursor={{ stroke: "var(--line-strong)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as (typeof data)[number];
              return (
                <TooltipBox
                  title={d.title}
                  rows={[
                    { label: weekly ? a.weekAverage : a.dayScore, value: d.score === null ? a.nothingDue : percent(d.score), color: "var(--color-royal)" },
                    ...(weekly || d.avg === null ? [] : [{ label: a.sevenDayAverage, value: percent(d.avg), color: "var(--color-violet)" }]),
                  ]}
                />
              );
            }}
          />
          <Area type="monotone" dataKey="score" stroke="var(--color-royal)" strokeWidth={2} fill="url(#an-area)" connectNulls dot={false} activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--surface)" }} />
          {!weekly && <Line type="monotone" dataKey="avg" stroke="var(--color-violet)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={false} />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Average score by weekday; the strongest day is named directly. */
export function WeekdayChart({ profile }: { profile: WeekdayAverage[] }) {
  const { t, f } = useI18n();
  const a = t.analytics.weekday;
  const percent = (v: number) => f.number(v / 100, { style: "percent" });
  const data = profile.map((p) => ({ day: f.cap(f.date.weekdayShort(p.sample)), name: f.cap(f.date.weekdayLong(p.sample)), value: p.average === null ? 0 : Math.round(p.average * 100), days: p.days }));
  const best = Math.max(...data.map((d) => d.value));
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 4, left: -14, bottom: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tick={AXIS} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v) => percent(Number(v))} tickLine={false} axisLine={false} tick={{ ...AXIS, fontSize: 10 }} />
          <Tooltip
            cursor={{ fill: "var(--surface-2)", radius: 6 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as (typeof data)[number];
              return <TooltipBox title={d.name} rows={[{ label: a.average, value: percent(d.value), color: "var(--color-royal)" }, { label: a.daysCounted, value: f.int(d.days) }]} />;
            }}
          />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={36}>
            {data.map((d) => (
              <Cell key={d.day} fill="var(--color-royal)" fillOpacity={d.value === best ? 1 : 0.38} />
            ))}
            <LabelList dataKey="value" position="top" formatter={(v) => (Number(v) === best && best > 0 ? percent(Number(v)) : "")} style={{ fill: "var(--text)", fontSize: 11, fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Tiny weekly bars for a habit row (no axis; values in the title). */
export function Sparkbars({ values, color }: { values: (number | null)[]; color: string }) {
  const { t } = useI18n();
  const w = 5;
  const gap = 2;
  const h = 22;
  const vs = values.slice(-26);
  return (
    <svg width={vs.length * (w + gap)} height={h} role="img" aria-label={t.analytics.byHabit.weeklyBarsLabel}>
      {vs.map((v, i) => {
        const bh = v === null ? 2 : Math.max(2, Math.round(v * h));
        return <rect key={i} x={i * (w + gap)} y={h - bh} width={w} height={bh} rx={1.5} fill={v === null ? "var(--track)" : color} fillOpacity={v === null ? 1 : 0.35 + 0.65 * v} />;
      })}
    </svg>
  );
}
