"use client";

import { CalendarCheck, ChevronLeft, ChevronRight, Flame, Gauge, Printer, Sparkles, TrendingUp, Trophy, TriangleAlert, type LucideIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AchievementBadge, achievementText } from "@/components/achievements/badge";
import { HabitIcon } from "@/components/habits/icon";
import { Card, CardHeader } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppStore } from "@/lib/client/store";
import { ACHIEVEMENTS, evaluateAchievements } from "@/lib/domain/achievements";
import { dateRange, todayIn, type ISODate } from "@/lib/domain/dates";
import { scoreSeries } from "@/lib/domain/scoring";
import { buildSummary, periodContaining, previousPeriod, shiftPeriod, type HabitSummary, type PeriodKind, type PeriodRange } from "@/lib/domain/summary";
import { BRAND_HEX } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { clamp, cn } from "@/lib/utils";
import { Kpi } from "../analytics/analytics-view";

const isDate = (v: string | null): v is ISODate => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function SummaryView() {
  const { ready, state, today } = useAppStore();
  const { t, f } = useI18n();
  const s = t.summary;
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  if (!ready) return <Skeleton className="h-96 rounded-[22px]" />;

  const kind: PeriodKind = params.get("period") === "month" ? "month" : "week";
  const at = params.get("date");
  // Default: the last complete week / month (what the Monday / 1st reminder points to).
  const range: PeriodRange = isDate(at) && at <= today ? periodContaining(kind, at) : previousPeriod(kind, today);
  const go = (next: { kind?: PeriodKind; date?: ISODate }) => {
    const q = new URLSearchParams({ period: next.kind ?? kind, ...(next.date ? { date: next.date } : {}) });
    router.replace(`${pathname}?${q}`, { scroll: false });
  };
  const sum = buildSummary(state.habits, state.logs, range, today);
  const canNext = shiftPeriod(range, 1).from <= today;

  const label =
    kind === "week"
      ? `${f.date.dayMonthShort(range.from)} – ${f.date.dayMonthYear(range.to)}`
      : f.cap(f.date.monthYear(range.from));
  const pct = (r: number) => f.number(clamp(r), { style: "percent" });
  const cur = sum.stats;
  const prev = sum.previousStats;
  const comparable = prev.activeDays > 0;

  // Achievements unlocked during the period (unlock time → the user's calendar day).
  const unlocked = Object.entries(state.achievements)
    .map(([key, iso]) => ({ key, day: todayIn(state.timezone, new Date(iso)) }))
    .filter((u) => u.day >= range.from && u.day <= range.to && ACHIEVEMENTS.some((a) => a.key === u.key));
  const progress = unlocked.length
    ? evaluateAchievements({ habits: state.habits, logs: state.logs, today, booksCompleted: state.booksCompleted, series: scoreSeries(state.habits, state.logs, today, 365) }, state.achievements)
    : [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{s.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="font-medium text-text">{label}</span>
            {sum.inProgress && <span className="rounded-full bg-amber/15 px-2 py-0.5 text-[11px] font-semibold text-[#8a5a00] dark:text-amber">{s.inProgress}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Segmented<PeriodKind>
            size="md"
            value={kind}
            onChange={(k) => go({ kind: k })}
            options={[
              { value: "week", label: s.week },
              { value: "month", label: s.month },
            ]}
          />
          <div className="flex items-center gap-1">
            <IconButton label={s.previous} Icon={ChevronLeft} onClick={() => go({ date: shiftPeriod(range, -1).from })} />
            <IconButton label={s.next} Icon={ChevronRight} disabled={!canNext} onClick={() => go({ date: shiftPeriod(range, 1).from })} />
          </div>
          <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-medium hover:bg-surface-3">
            <Printer size={15} /> {s.print}
          </button>
        </div>
      </header>

      {sum.series.length === 0 || cur.activeDays === 0 ? (
        <Card className="p-6 text-sm text-muted">{s.noData}</Card>
      ) : (
        <>
          <p className="px-1 text-xs text-muted">{s.vsPrevious(kind === "week" ? s.previousWeek : s.previousMonth)}</p>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Kpi Icon={Gauge} color="royal" label={s.kpi.average} value={cur.average === null ? "—" : pct(cur.average)} delta={comparable && cur.average !== null && prev.average !== null ? Math.round((cur.average - prev.average) * 100) : null} unit={t.analytics.units.points} />
            <Kpi Icon={CalendarCheck} color="lime" label={s.kpi.perfectDays} value={f.int(cur.perfectDays)} delta={comparable ? cur.perfectDays - prev.perfectDays : null} />
            <Kpi Icon={Trophy} color="violet" label={s.kpi.marks} value={f.int(cur.marks)} delta={comparable ? cur.marks - prev.marks : null} />
            <Kpi Icon={Flame} color="ember" label={s.kpi.bestRun} value={`${f.int(cur.bestRun)} ${t.analytics.units.days}`} delta={comparable ? cur.bestRun - prev.bestRun : null} unit={t.analytics.units.days} />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
            <Card className="p-5">
              <CardHeader title={s.daily} />
              <DayBars series={sum.series} range={range} />
            </Card>
            <Card className="p-5">
              <CardHeader title={s.highlights} />
              <ul className="mt-4 space-y-3">
                {sum.best && <Highlight Icon={Sparkles} color="lime" label={s.best} item={sum.best} value={pct(sum.best.rate ?? 0)} />}
                {sum.improved && <Highlight Icon={TrendingUp} color="royal" label={s.improved} item={sum.improved.item} value={s.pointsUp(Math.round(sum.improved.delta * 100))} />}
                {sum.attention && <Highlight Icon={TriangleAlert} color="amber" label={s.attention} item={sum.attention} value={pct(sum.attention.rate ?? 0)} />}
              </ul>
            </Card>
          </div>

          <Card className="p-5 sm:p-6">
            <CardHeader title={s.habits} />
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-[0.08em] text-subtle">
                    <th className="pb-2 font-semibold">{s.habit}</th>
                    <th className="pb-2 font-semibold">{s.done}</th>
                    <th className="pb-2 font-semibold">{s.rate}</th>
                    <th className="pb-2 text-right font-semibold">{s.change}</th>
                    <th className="pb-2 pl-6 font-semibold">{s.totals}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sum.habits.map((h) => (
                    <HabitLine key={h.habit.id} item={h} comparable={comparable} />
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <CardHeader title={s.unlocked} />
            {unlocked.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{s.noneUnlocked}</p>
            ) : (
              <ul className="mt-4 flex flex-wrap gap-4">
                {unlocked.map((u) => {
                  const a = progress.find((p) => p.def.key === u.key);
                  const text = achievementText(u.key as Parameters<typeof achievementText>[0], t);
                  return (
                    <li key={u.key} className="flex w-[220px] items-center gap-3">
                      {a && <AchievementBadge a={a} size={48} />}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{text.name}</p>
                        <p className="text-xs text-muted">{f.date.dayMonth(u.day)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function IconButton({ label, Icon, onClick, disabled }: { label: string; Icon: LucideIcon; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-10 place-items-center rounded-full bg-surface-2 text-text transition hover:bg-surface-3 disabled:opacity-40">
      <Icon size={17} />
    </button>
  );
}

/** One bar per day (score 0–100%); days with nothing scheduled are shown as a dash. */
function DayBars({ series, range }: { series: ReturnType<typeof buildSummary>["series"]; range: PeriodRange }) {
  const { f } = useI18n();
  const week = range.kind === "week";
  const byDate = new Map(series.map((d) => [d.date, d]));
  const days = dateRange(range.from, range.to);
  return (
    <div className="mt-4">
      <div className={cn("flex h-40 items-end", week ? "gap-3" : "gap-[3px]")} role="list">
        {days.map((d) => {
          const s = byDate.get(d);
          const score = s?.score ?? null;
          const title = `${f.cap(f.date.weekdayShort(d))} ${f.date.dayMonthShort(d)} · ${score === null ? "—" : f.number(score, { style: "percent" })}${s ? ` · ${s.completed}/${s.scheduled}` : ""}`;
          return (
            <div key={d} role="listitem" aria-label={title} title={title} className="group flex h-full min-w-0 flex-1 flex-col justify-end">
              {score === null ? (
                <span className="mx-auto mb-0.5 h-0.5 w-3 rounded bg-line-strong" />
              ) : (
                <span
                  className="w-full rounded-t-[4px] transition group-hover:opacity-80"
                  style={{ height: `${Math.max(3, score * 100)}%`, background: score >= 1 ? "var(--color-lime)" : "var(--color-royal)" }}
                />
              )}
            </div>
          );
        })}
      </div>
      <div className={cn("mt-2 flex text-[10px] text-subtle", week ? "gap-3" : "gap-[3px]")}>
        {days.map((d, i) => (
          <span key={d} className="min-w-0 flex-1 text-center tabular-nums">
            {week ? f.cap(f.date.weekdayShort(d)) : i % 5 === 0 || i === days.length - 1 ? f.date.dayNum(d) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function Highlight({ Icon, color, label, item, value }: { Icon: LucideIcon; color: string; label: string; item: HabitSummary; value: string }) {
  const c = `var(--color-${color})`;
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-surface-2/70 p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${c} 14%, transparent)`, color: c }}>
        <Icon size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">{label}</p>
        <p className="truncate text-sm font-semibold">{item.habit.name}</p>
      </div>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
    </li>
  );
}

function HabitLine({ item, comparable }: { item: HabitSummary; comparable: boolean }) {
  const { t, f } = useI18n();
  const s = t.summary;
  const h = item.habit;
  const color = BRAND_HEX[h.color];
  const delta = comparable && item.rate !== null && item.previousRate !== null ? Math.round((item.rate - item.previousRate) * 100) : null;
  const unit = h.visual === "moon_sleep" ? t.tracking.hoursShort : h.unit;
  const num = (n: number) => f.number(n, { maximumFractionDigits: n < 100 ? 1 : 0 });
  return (
    <tr>
      <td className="py-3 pr-3">
        <span className="flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: `${color}18`, color }}>
            <HabitIcon name={h.icon} size={15} />
          </span>
          <span className="truncate font-medium">{h.name}</span>
        </span>
      </td>
      <td className="py-3 pr-3 tabular-nums text-muted">
        {item.weeksMet ? s.weeksMet(item.weeksMet.met, item.weeksMet.of) : `${item.done}/${item.due}`}
        {item.slips > 0 && <span className="ml-2 text-xs text-rose">{s.slips(item.slips)}</span>}
      </td>
      <td className="py-3 pr-3">
        {item.rate === null ? (
          "—"
        ) : (
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-surface-2">
              <span className="block h-full rounded-full" style={{ width: `${item.rate * 100}%`, background: color }} />
            </span>
            <span className="tabular-nums">{f.number(item.rate, { style: "percent" })}</span>
          </span>
        )}
      </td>
      <td className={cn("py-3 text-right tabular-nums", delta && delta > 0 ? "text-[#4f7f08] dark:text-lime" : "text-muted")}>
        {delta === null ? "—" : `${f.number(delta, { signDisplay: "exceptZero" })} ${t.analytics.units.points}`}
      </td>
      <td className="py-3 pl-6 tabular-nums text-muted">
        {item.total === null || item.total === 0
          ? "—"
          : h.visual === "moon_sleep"
            ? `${num(item.average ?? 0)} ${unit} ${s.perLoggedDay}`
            : `${num(item.total)} ${unit} · ${num(item.average ?? 0)} ${s.perLoggedDay}`}
      </td>
    </tr>
  );
}
