"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { addDays, isoWeekday, type ISODate } from "@/lib/domain/dates";
import type { DaySummary } from "@/lib/domain/scoring";
import { useI18n } from "@/lib/i18n/client";
import { TooltipBox } from "./chart-tooltip";

type Range = "30" | "90" | "365";
/** Sequential, one hue (royal), light → dark. Level 0 = nothing logged. */
const LEVELS = [0.14, 0.32, 0.52, 0.74, 1];
/** Monday 1 Jan 2024 onwards: a reference week for weekday names (index 0 = Monday). */
const WEEK = Array.from({ length: 7 }, (_, i) => addDays("2024-01-01", i));

function level(score: number | null) {
  if (score === null) return -1;
  if (score === 0) return 0;
  return Math.min(4, Math.floor(score * 4.999)) as number;
}

export function ActivityHeatmap({ series, today }: { series: DaySummary[]; today: ISODate }) {
  const { t, f } = useI18n();
  const [range, setRange] = useState<Range>("90");
  const wrap = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAvail(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [hover, setHover] = useState<{ s: DaySummary; x: number; y: number } | null>(null);

  const n = Number(range);
  const days = series.slice(-n);
  // Pad the start so columns are whole ISO weeks (Mon at top).
  const pad = isoWeekday(days[0].date) - 1;
  const cells: (DaySummary | null)[] = [...Array(pad).fill(null), ...days];
  const weeks = Math.ceil(cells.length / 7);
  const gap = range === "365" ? 3 : 5;
  const maxCell = range === "30" ? 34 : range === "90" ? 24 : 16;
  const fit = avail ? Math.floor((avail - 40) / weeks) - gap : 12;
  const cell = Math.max(9, Math.min(maxCell, fit));
  const width = weeks * (cell + gap);
  const height = 7 * (cell + gap) + 18;

  const scored = days.filter((d) => d.score !== null);
  const avg = scored.reduce((a, d) => a + (d.score ?? 0), 0) / Math.max(1, scored.length);
  const perfect = scored.filter((d) => (d.score ?? 0) >= 1).length;

  const byWeekday = Array.from({ length: 7 }, (_, i) => {
    const xs = scored.filter((d) => isoWeekday(d.date) === i + 1);
    return xs.reduce((a, d) => a + (d.score ?? 0), 0) / Math.max(1, xs.length);
  });
  const bestWd = byWeekday.indexOf(Math.max(...byWeekday));
  const WD = WEEK.map((d) => t.dashboard.weekdayPlural(f.cap(f.date.weekdayLong(d))));

  const monthLabels: { x: number; label: string; month: string }[] = [];
  for (let w = 0; w < weeks; w++) {
    const first = cells.slice(w * 7, w * 7 + 7).find(Boolean);
    if (!first) continue;
    const lastLabel = monthLabels[monthLabels.length - 1];
    if (lastLabel && lastLabel.month !== first.date.slice(5, 7) && w * (cell + gap) - lastLabel.x < 28) monthLabels.pop();
    if (!lastLabel || lastLabel.month !== first.date.slice(5, 7)) monthLabels.push({ x: w * (cell + gap), label: f.date.monthShort(first.date), month: first.date.slice(5, 7) });
  }

  return (
    <Card className="relative p-5" data-heat>
      <CardHeader
        title={t.dashboard.heatmapTitle}
        subtitle={t.dashboard.heatmapSubtitle(Math.round(avg * 100), perfect)}
        action={
          <Segmented
            value={range}
            onChange={setRange}
            options={[
              { value: "30", label: t.dashboard.range30 },
              { value: "90", label: t.dashboard.range90 },
              { value: "365", label: t.dashboard.rangeYear },
            ]}
          />
        }
      />
      <div className="mt-5 flex flex-col gap-6 xl:flex-row xl:items-start">
      <div ref={wrap} className="scrollbar-none min-w-0 flex-1 overflow-x-auto">
        <div className="flex gap-3">
          <div className="flex shrink-0 flex-col pt-[18px] text-[10px] text-subtle" style={{ gap }}>
            {WEEK.map((d, i) => (i % 2 ? "" : f.cap(f.date.weekdayShort(d)))).map((l, i) => (
              <span key={i} style={{ height: cell, lineHeight: `${cell}px` }}>{l}</span>
            ))}
          </div>
          <svg width={width} height={height} className="shrink-0" onMouseLeave={() => setHover(null)} role="img" aria-label={t.dashboard.heatmapAria}>
            {monthLabels.map((m) => (
              <text key={m.x} x={m.x} y={10} fontSize="10" fill="var(--subtle)">{m.label}</text>
            ))}
            {cells.map((c, i) => {
              if (!c) return null;
              const w = Math.floor(i / 7);
              const d = i % 7;
              const x = w * (cell + gap);
              const y = 18 + d * (cell + gap);
              const lv = level(c.score);
              const isToday = c.date === today;
              return (
                <rect
                  key={c.date}
                  x={x}
                  y={y}
                  width={cell}
                  height={cell}
                  rx={range === "365" ? 2.5 : 5}
                  fill={lv < 0 ? "transparent" : lv === 0 ? "var(--track)" : "var(--color-royal)"}
                  fillOpacity={lv <= 0 ? 1 : LEVELS[lv]}
                  stroke={isToday ? "var(--text)" : lv < 0 ? "var(--line-strong)" : "none"}
                  strokeWidth={isToday ? 1.5 : 1}
                  strokeDasharray={lv < 0 && !isToday ? "2 2" : undefined}
                  onMouseEnter={(ev) => {
                    const card = ev.currentTarget.closest("[data-heat]")!.getBoundingClientRect();
                    const r = ev.currentTarget.getBoundingClientRect();
                    setHover({ s: c, x: r.left - card.left + r.width / 2, y: r.top - card.top - 6 });
                  }}
                  className="transition-opacity hover:opacity-80"
                />
              );
            })}
          </svg>
        </div>
      <div className="mt-3 flex items-center justify-start pl-9 gap-1.5 text-[10px] text-subtle">
        {t.dashboard.less}
        <span className="h-2.5 w-2.5 rounded-[3px] bg-track" />
        {LEVELS.slice(1).map((o) => (
          <span key={o} className="h-2.5 w-2.5 rounded-[3px] bg-royal" style={{ opacity: o }} />
        ))}
        {t.dashboard.more}
      </div>
      </div>
      <dl className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 xl:w-64 xl:grid-cols-2">
        <Insight label={t.dashboard.average} value={`${Math.round(avg * 100)}%`} />
        <Insight label={t.dashboard.perfectDays} value={f.int(perfect)} />
        <Insight label={t.dashboard.daysLogged} value={f.int(scored.filter((d) => (d.score ?? 0) > 0).length)} />
        <Insight label={t.dashboard.strongestOn} value={WD[bestWd]} />
        <div className="col-span-2 rounded-2xl bg-surface-2/70 p-3 sm:col-span-4 xl:col-span-2">
          <dt className="mb-2 text-[11px] text-muted">{t.dashboard.byWeekday}</dt>
          <dd className="flex h-14 items-end gap-1.5">
            {byWeekday.map((v, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${WD[i]}: ${Math.round(v * 100)}%`}>
                <div className="w-full rounded-[4px] bg-royal" style={{ height: `${Math.max(6, v * 40)}px`, opacity: i === bestWd ? 1 : 0.45 }} />
                <span className="text-[9px] text-subtle">{f.date.weekdayNarrow(WEEK[i])}</span>
              </div>
            ))}
          </dd>
        </div>
      </dl>
      </div>
      {hover && (
        <div className="absolute z-10" style={{ left: hover.x, top: hover.y, transform: "translate(-50%, -100%)" }}>
          <TooltipBox
            title={f.cap(f.date.full(hover.s.date))}
            rows={
              hover.s.score === null
                ? [{ label: t.dashboard.nothingScheduled, value: t.dashboard.rest }]
                : [
                    { label: t.dashboard.completion, value: `${Math.round(hover.s.score * 100)}%` },
                    { label: t.dashboard.habitsDone, value: `${hover.s.completed}/${hover.s.scheduled}` },
                  ]
            }
          />
        </div>
      )}
    </Card>
  );
}


function Insight({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2/70 px-3 py-2.5">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="font-display text-[15px] font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
