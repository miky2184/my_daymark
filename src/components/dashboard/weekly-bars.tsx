"use client";

import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader } from "@/components/ui/card";
import type { DaySummary } from "@/lib/domain/scoring";
import { useI18n } from "@/lib/i18n/client";
import { TooltipBox } from "./chart-tooltip";

export function WeeklyBars({ series, today }: { series: DaySummary[]; today: string }) {
  const { t, f } = useI18n();
  const data = series.slice(-7).map((s) => ({
    date: s.date,
    label: f.date.weekdayShort(s.date),
    pct: s.score === null ? 0 : Math.round(s.score * 100),
    completed: s.completed,
    scheduled: s.scheduled,
  }));
  const counted = data.filter((d) => d.scheduled > 0);
  const avg = Math.round(counted.reduce((a, d) => a + d.pct, 0) / Math.max(1, counted.length));

  return (
    <Card className="flex flex-col p-5">
      <CardHeader title={t.dashboard.weeklyTitle} subtitle={t.dashboard.weeklySubtitle} action={<span className="font-display text-xl font-semibold tabular-nums">{avg}%<span className="ml-1 text-xs font-normal text-muted">{t.dashboard.avg}</span></span>} />
      <div className="mt-4 h-48 flex-auto">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 0, left: -28, bottom: 0 }} barCategoryGap="28%">
            <defs>
              <linearGradient id="wk-bar" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="var(--color-royal)" />
                <stop offset="100%" stopColor="var(--color-violet)" />
              </linearGradient>
            </defs>
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--subtle)", fontSize: 11 }} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--subtle)", fontSize: 10 }} />
            <Tooltip
              cursor={{ fill: "var(--surface-2)", radius: 8 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof data)[number];
                return <TooltipBox title={f.cap(f.date.full(d.date))} rows={[{ label: t.dashboard.completion, value: `${d.pct}%` }, { label: t.dashboard.habitsDone, value: `${d.completed}/${d.scheduled}` }]} />;
              }}
            />
            <Bar dataKey="pct" radius={[6, 6, 6, 6]} maxBarSize={30} background={{ fill: "var(--track)", radius: 6 }}>
              {data.map((d) => (
                <Cell key={d.date} fill={d.date === today ? "url(#wk-bar)" : "var(--color-royal)"} fillOpacity={d.date === today ? 1 : 0.78} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
