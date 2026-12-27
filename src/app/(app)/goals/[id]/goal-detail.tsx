"use client";

import { Archive, ArchiveRestore, LoaderCircle, Pencil, Plus, Trash2, Watch, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TooltipBox } from "@/components/dashboard/chart-tooltip";
import { fmtDelta, fmtValue, ProgressBar, StateChip } from "@/components/goals/goal-ui";
import { HabitIcon } from "@/components/habits/icon";
import { Card, CardHeader } from "@/components/ui/card";
import { useAppStore } from "@/lib/client/store";
import type { ISODate } from "@/lib/domain/dates";
import { accumulateProgress, sortEntries, targetProgress, targetSeries, type Goal, type GoalEntry } from "@/lib/domain/goals";
import { completionRate } from "@/lib/domain/scoring";
import { BRAND_HEX } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import type { GoalWithEntries } from "@/lib/services/goals";
import { cn } from "@/lib/utils";
import { addEntry, removeEntry, removeGoal, setArchived } from "../actions";

export function GoalDetail({ goal }: { goal: GoalWithEntries }) {
  const { today } = useAppStore();
  const color = BRAND_HEX[goal.color];
  return (
    <div className="space-y-5">
      <Header goal={goal} today={today} />
      <div className="grid gap-5 lg:grid-cols-[1fr_340px] lg:items-start">
        <div className="space-y-5">
          {goal.kind === "target" ? <TargetSummary goal={goal} today={today} color={color} /> : <AccumulateSummary goal={goal} today={today} color={color} />}
          {goal.kind === "target" ? <TargetChart goal={goal} today={today} color={color} /> : <PeriodChart goal={goal} today={today} color={color} />}
          <LinkedHabits goal={goal} today={today} />
        </div>
        <div className="space-y-5">
          <AddEntry goal={goal} today={today} />
          <History goal={goal} />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ header */

function Header({ goal, today }: { goal: GoalWithEntries; today: ISODate }) {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const btn = "inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition disabled:opacity-50";
  let chip: React.ReactNode;
  if (goal.kind === "target") {
    const s = targetProgress(goal, goal.entries, today).state;
    chip = <StateChip state={s} label={t.goals.state[s]} />;
  } else {
    const met = accumulateProgress(goal, goal.entries, today).current.met;
    chip = <StateChip state={met ? "met" : "open"} label={met ? t.goals.state.done : t.goals.thisPeriod[goal.period ?? "month"]} />;
  }
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 px-1">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: BRAND_HEX[goal.color] }} />
          <h1 className="truncate font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{goal.name}</h1>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
          {chip}
          <span>{t.goals.kinds[goal.kind]}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={`/goals/${goal.id}/edit`} className={cn(btn, "bg-royal text-white hover:bg-[#1f57d6]")}>
          <Pencil size={14} /> {t.goals.actions.edit}
        </Link>
        <button disabled={pending} onClick={() => start(async () => void (await setArchived(goal.id, goal.status === "active")))} className={cn(btn, "bg-surface-2 hover:bg-surface-3")}>
          {goal.status === "active" ? <Archive size={14} /> : <ArchiveRestore size={14} />}
          {goal.status === "active" ? t.goals.actions.archive : t.goals.actions.restore}
        </button>
        {confirm ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose/10 py-1 pl-3 pr-1 text-sm text-rose">
            {t.goals.actions.confirmDelete}
            <button disabled={pending} onClick={() => start(() => removeGoal(goal.id))} className={cn(btn, "h-7 bg-rose px-3 text-white")}>
              {t.goals.actions.yesDelete}
            </button>
            <button onClick={() => setConfirm(false)} className={cn(btn, "h-7 px-2 text-rose")}>
              {t.goals.form.cancel}
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirm(true)} aria-label={t.goals.actions.delete} className={cn(btn, "text-muted hover:bg-rose/10 hover:text-rose")}>
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ summaries */

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wider text-subtle">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function TargetSummary({ goal: g, today, color }: { goal: GoalWithEntries; today: ISODate; color: string }) {
  const { t, f } = useI18n();
  const p = targetProgress(g, g.entries, today);
  const v = (n: number) => fmtValue(f, n, g.unit);
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted">{t.goals.average7}</p>
          <p className="mt-1 font-display text-4xl font-semibold tabular-nums tracking-tight">{p.current == null ? "—" : v(p.current)}</p>
          <p className="mt-1 text-sm text-muted">
            {t.goals.of(v(g.targetValue))}
            {p.remaining ? ` · ${t.goals.toGo(v(p.remaining))}` : ""}
          </p>
        </div>
        <span className="font-display text-2xl font-semibold tabular-nums text-muted">{Math.round(p.progress * 100)}%</span>
      </div>
      <div className="mt-4">
        <ProgressBar value={p.progress} color={color} />
        <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-subtle">
          <span>{g.startValue == null ? "" : v(g.startValue)}</span>
          <span>{v(g.targetValue)}</span>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
        <Stat label={t.goals.stats.latest} value={p.latestDate ? f.date.dayMonthShort(p.latestDate) : "—"} />
        {p.planned != null && <Stat label={t.goals.stats.plan} value={v(p.planned)} />}
        <Stat label={t.goals.stats.pace} value={p.pace == null ? "—" : fmtDelta(f, p.pace, g.unit)} />
        {p.plannedEnd && <Stat label={t.goals.stats.end} value={f.date.dayMonthYear(p.plannedEnd)} />}
      </div>
      {p.pace == null && p.current != null && <p className="mt-3 text-xs text-muted">{t.goals.paceUnknown}</p>}
    </Card>
  );
}

function AccumulateSummary({ goal: g, today, color }: { goal: GoalWithEntries; today: ISODate; color: string }) {
  const { t, f } = useI18n();
  const p = accumulateProgress(g, g.entries, today);
  const period = g.period ?? "month";
  const v = (n: number) => fmtValue(f, n, g.unit);
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted">{t.goals.thisPeriod[period]}</p>
          <p className="mt-1 font-display text-4xl font-semibold tabular-nums tracking-tight">{v(p.current.total)}</p>
          <p className="mt-1 text-sm text-muted">
            {t.goals.of(v(g.targetValue))}
            {p.remaining ? ` · ${t.goals.toGo(v(p.remaining))}` : ""}
          </p>
        </div>
        <span className="font-display text-2xl font-semibold tabular-nums text-muted">{Math.round(p.progress * 100)}%</span>
      </div>
      <div className="mt-4">
        <ProgressBar value={p.progress} color={color} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
        <Stat label={t.goals.stats.left} value={t.goals.daysLeft(p.daysLeft)} />
        <Stat label={t.goals.stats.total} value={t.goals.totalSince(v(p.total), f.date.dayMonthShort(g.startDate))} />
        <Stat label={t.goals.stats.streak} value={t.goals.periodsInRow(p.streak, period)} />
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ charts */

function Legend({ items }: { items: { label: string; color: string; dashed?: boolean; dot?: boolean }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.dot ? (
            <span className="h-2 w-2 rounded-full" style={{ background: i.color }} />
          ) : (
            <span className={cn("w-4", i.dashed ? "border-t-2 border-dashed" : "h-0.5 rounded")} style={i.dashed ? { borderColor: i.color } : { background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}

function TargetChart({ goal: g, today, color }: { goal: Goal & { entries: GoalEntry[] }; today: ISODate; color: string }) {
  const { t, f } = useI18n();
  const rows = targetSeries(g, g.entries, today).map((r) => ({ ...r, label: f.date.dayMonthShort(r.date) }));
  const values = rows.flatMap((r) => [r.value, r.trend, r.planned]).filter((x): x is number => x != null);
  if (!g.entries.length) return null;
  const lo = Math.min(...values, g.targetValue);
  const hi = Math.max(...values, g.targetValue);
  const pad = Math.max(0.5, (hi - lo) * 0.1);
  const v = (n: number | null) => (n == null ? "—" : fmtValue(f, n, g.unit));
  return (
    <Card className="p-5">
      <CardHeader title={t.goals.chart.title} />
      <div className="mt-4 h-60">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: "var(--subtle)", fontSize: 11 }} />
            <YAxis
              domain={[Math.floor((lo - pad) * 2) / 2, Math.ceil((hi + pad) * 2) / 2]}
              tickLine={false}
              axisLine={false}
              tickFormatter={(n: number) => f.number(n, { maximumFractionDigits: 1 })}
              tick={{ fill: "var(--subtle)", fontSize: 10 }}
            />
            <ReferenceLine y={g.targetValue} stroke="var(--line-strong)" strokeDasharray="2 4" label={{ value: t.goals.chart.target, position: "insideTopRight", fill: "var(--subtle)", fontSize: 10 }} />
            <Tooltip
              cursor={{ stroke: "var(--line-strong)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof rows)[number];
                return (
                  <TooltipBox
                    title={f.cap(f.date.full(d.date))}
                    rows={[
                      ...(d.value != null ? [{ label: t.goals.chart.reading, value: v(d.value), color }] : []),
                      ...(d.trend != null ? [{ label: t.goals.chart.trend, value: v(d.trend), color: "var(--text)" }] : []),
                      ...(d.planned != null ? [{ label: t.goals.chart.plan, value: v(d.planned), color: "var(--subtle)" }] : []),
                    ]}
                  />
                );
              }}
            />
            <Line dataKey="planned" stroke="var(--subtle)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} activeDot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="trend" stroke="var(--text)" strokeWidth={2} dot={false} activeDot={false} connectNulls isAnimationActive={false} />
            <Line dataKey="value" stroke="none" dot={{ r: 4, fill: color, stroke: "var(--surface)", strokeWidth: 2 }} activeDot={{ r: 5, fill: color, stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <Legend
        items={[
          { label: t.goals.chart.reading, color, dot: true },
          { label: t.goals.chart.trend, color: "var(--text)" },
          ...(g.rate ? [{ label: t.goals.chart.plan, color: "var(--subtle)", dashed: true }] : []),
        ]}
      />
    </Card>
  );
}

function PeriodChart({ goal: g, today, color }: { goal: GoalWithEntries; today: ISODate; color: string }) {
  const { t, f } = useI18n();
  const p = accumulateProgress(g, g.entries, today);
  const period = g.period ?? "month";
  const rows = [...p.history].reverse().concat(p.current).map((r) => ({ ...r, label: period === "month" ? f.cap(f.date.monthShort(r.start)) : f.date.dayMonthShort(r.start) }));
  if (rows.length < 2 && !g.entries.length) return null;
  return (
    <Card className="p-5">
      <CardHeader title={t.goals.chart.title} />
      <div className="mt-4 h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--subtle)", fontSize: 11 }} />
            <YAxis tickLine={false} axisLine={false} tickFormatter={(n: number) => f.number(n, { maximumFractionDigits: 0 })} tick={{ fill: "var(--subtle)", fontSize: 10 }} />
            <ReferenceLine y={g.targetValue} stroke="var(--line-strong)" strokeDasharray="2 4" />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof rows)[number];
                return (
                  <TooltipBox
                    title={`${f.date.dayMonthShort(d.start)} – ${f.date.dayMonthShort(d.end)}`}
                    rows={[
                      { label: t.goals.chart.total, value: fmtValue(f, d.total, g.unit), color },
                      { label: t.goals.chart.target, value: fmtValue(f, g.targetValue, g.unit) },
                    ]}
                  />
                );
              }}
            />
            <Bar dataKey="total" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
              {rows.map((r) => (
                <Cell key={r.start} fill={color} fillOpacity={r.met ? 1 : 0.45} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Legend
        items={[
          { label: t.goals.chart.total, color, dot: true },
          { label: t.goals.chart.target, color: "var(--line-strong)", dashed: true },
        ]}
      />
    </Card>
  );
}

/* ------------------------------------------------------------------ entries */

function AddEntry({ goal, today }: { goal: GoalWithEntries; today: ISODate }) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const amount = goal.kind === "accumulate";
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(value.replace(",", "."));
    if (!value.trim() || !Number.isFinite(n)) return setError(t.goals.errors.invalidValue);
    start(async () => {
      const r = await addEntry(goal.id, { date, value: n });
      setError(r.error);
      if (!r.error) setValue("");
    });
  };
  const input = "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15";
  return (
    <Card className="p-5">
      <CardHeader title={amount ? t.goals.add.titleAmount : t.goals.add.title} />
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-muted">
              {amount ? t.goals.add.amount : t.goals.add.value}
              {goal.unit ? ` (${goal.unit})` : ""}
            </span>
            <input className={input} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-muted">{t.goals.add.date}</span>
            <input type="date" className={input} value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        {error && <p className="text-xs text-rose">{error}</p>}
        <button type="submit" disabled={pending} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-royal text-sm font-semibold text-white transition hover:bg-[#1f57d6] disabled:opacity-70">
          {pending ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} strokeWidth={2.5} />} {t.goals.add.submit}
        </button>
        {goal.source === "garmin_weight" && <p className="text-xs text-muted">{t.goals.add.garminNote}</p>}
      </form>
    </Card>
  );
}

function History({ goal }: { goal: GoalWithEntries }) {
  const { t, f } = useI18n();
  const [all, setAll] = useState(false);
  const [pending, start] = useTransition();
  const sorted = sortEntries(goal.entries).reverse();
  const shown = all ? sorted : sorted.slice(0, 12);
  return (
    <Card className="p-5">
      <CardHeader title={t.goals.entries.title} />
      {sorted.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t.goals.entries.empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {shown.map((e) => (
            <li key={e.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-20 shrink-0 text-muted">{f.date.dayMonthShort(e.date)}</span>
              <span className="flex-1 font-semibold tabular-nums">{fmtValue(f, e.value, goal.unit)}</span>
              {e.source === "garmin" && (
                <span className="inline-flex items-center gap-1 text-[11px] text-subtle">
                  <Watch size={12} /> {t.goals.entries.garmin}
                </span>
              )}
              <button
                disabled={pending}
                onClick={() => start(async () => void (await removeEntry(e.id)))}
                aria-label={t.goals.entries.remove}
                className="grid h-7 w-7 place-items-center rounded-full text-subtle transition hover:bg-rose/10 hover:text-rose disabled:opacity-50"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {sorted.length > shown.length && (
        <button onClick={() => setAll(true)} className="mt-2 text-xs font-medium text-royal hover:underline">
          +{sorted.length - shown.length}
        </button>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ habits */

function LinkedHabits({ goal, today }: { goal: Goal; today: ISODate }) {
  const { t } = useI18n();
  const { state } = useAppStore();
  const habits = goal.habitIds.map((id) => state.habits.find((h) => h.id === id)).filter((h) => h != null);
  return (
    <Card className="p-5">
      <CardHeader title={t.goals.linked.title} subtitle={habits.length ? t.goals.linked.consistency : undefined} />
      {habits.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t.goals.linked.none}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {habits.map((h) => {
            const rate = completionRate(h, state.logs, today, 28);
            const c = BRAND_HEX[h.color];
            return (
              <li key={h.id}>
                <Link href={`/habits/${h.id}`} className="flex items-center gap-3 rounded-xl transition hover:bg-surface-2/60">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${c}1c`, color: c }}>
                    <HabitIcon name={h.icon} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{h.name}</span>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-track">
                      <span className="block h-full rounded-full" style={{ width: `${(rate ?? 0) * 100}%`, background: c }} />
                    </span>
                  </span>
                  <span className="w-11 text-right text-sm font-semibold tabular-nums">{rate == null ? "—" : `${Math.round(rate * 100)}%`}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
