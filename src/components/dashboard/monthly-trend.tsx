"use client";

import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader } from "@/components/ui/card";
import type { DaySummary } from "@/lib/domain/scoring";
import { useI18n } from "@/lib/i18n/client";
import { TooltipBox } from "./chart-tooltip";

/** Daily score for the last 30 days with a 7-day rolling average. */
export function MonthlyTrend({ series }: { series: DaySummary[] }) {
  const { t, f } = useI18n();
  const last = series.slice(-30);
  const data = last.map((s, i) => {
    const idx = series.length - 30 + i;
    const win = series.slice(Math.max(0, idx - 6), idx + 1).filter((x) => x.score !== null);
    const avg = win.reduce((a, x) => a + (x.score ?? 0), 0) / Math.max(1, win.length);
    return { date: s.date, label: f.date.dayMonthShort(s.date), score: s.score === null ? null : Math.round(s.score * 100), avg: Math.round(avg * 100) };
  });
  const first = data.slice(0, 7).reduce((a, d) => a + d.avg, 0) / 7;
  const lastW = data.slice(-7).reduce((a, d) => a + d.avg, 0) / 7;
  const delta = Math.round(lastW - first);

  return (
    <Card className="p-5">
      <CardHeader
        title={t.dashboard.monthlyTitle}
        subtitle={t.dashboard.monthlySubtitle}
        action={
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${delta >= 0 ? "bg-lime/15 text-[#4f7f08] dark:text-lime" : "bg-rose/12 text-rose"}`}>
            {t.dashboard.pointsVs(`${delta >= 0 ? "+" : ""}${f.int(delta)}`)}
          </span>
        }
      />
      <div className="mt-4 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 4, left: -28, bottom: 0 }}>
            <defs>
              <linearGradient id="mt-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-royal)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--color-royal)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} interval={6} tick={{ fill: "var(--subtle)", fontSize: 11 }} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--subtle)", fontSize: 10 }} />
            <Tooltip
              cursor={{ stroke: "var(--line-strong)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof data)[number];
                return (
                  <TooltipBox
                    title={f.cap(f.date.full(d.date))}
                    rows={[
                      { label: t.dashboard.dayScore, value: d.score === null ? "—" : `${d.score}%`, color: "var(--color-royal)" },
                      { label: t.dashboard.weekAvgShort, value: `${d.avg}%`, color: "var(--color-violet)" },
                    ]}
                  />
                );
              }}
            />
            <Area type="monotone" dataKey="score" stroke="var(--color-royal)" strokeWidth={2} fill="url(#mt-area)" dot={false} activeDot={{ r: 4.5, strokeWidth: 2, stroke: "var(--surface)" }} />
            <Line type="monotone" dataKey="avg" stroke="var(--color-violet)" strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex gap-4 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-royal" /> {t.dashboard.dayScore}</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded border-t-2 border-dashed border-violet" /> {t.dashboard.weekAvg}</span>
      </div>
    </Card>
  );
}
