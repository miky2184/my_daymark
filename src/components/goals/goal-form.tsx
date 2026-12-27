"use client";

import { Check, LoaderCircle, PiggyBank, Scale } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { saveGoal, type GoalFormState } from "@/app/(app)/goals/actions";
import { HabitIcon } from "@/components/habits/icon";
import { Segmented } from "@/components/ui/segmented";
import { useAppStore } from "@/lib/client/store";
import type { Goal, GoalKind, GoalPeriod, GoalSource } from "@/lib/domain/goals";
import { BRAND_HEX, type BrandColor } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

interface Values {
  name: string;
  kind: GoalKind;
  unit: string;
  color: BrandColor;
  source: GoalSource;
  startValue: string;
  targetValue: string;
  rate: string;
  period: GoalPeriod;
  startDate: string;
  habitIds: string[];
}

const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
const str = (n: number | null | undefined) => (n == null ? "" : String(n));

export function GoalForm({ goal }: { goal?: Goal }) {
  const { t } = useI18n();
  const { state, today } = useAppStore();
  const hasGarmin = state.wearables.includes("garmin");
  const [v, setV] = useState<Values>(() =>
    goal
      ? {
          name: goal.name,
          kind: goal.kind,
          unit: goal.unit,
          color: goal.color,
          source: goal.source,
          startValue: str(goal.startValue),
          targetValue: str(goal.targetValue),
          rate: str(goal.rate),
          period: goal.period ?? "month",
          startDate: goal.startDate,
          habitIds: goal.habitIds,
        }
      : { name: "", kind: "target", unit: "", color: "royal", source: "manual", startValue: "", targetValue: "", rate: "", period: "month", startDate: today, habitIds: [] },
  );
  const [result, setResult] = useState<GoalFormState>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((p) => ({ ...p, [k]: val }));
  const err = result.fieldErrors ?? {};
  const g = t.goals.form;

  const preset = (p: "weight" | "savings") =>
    setV((prev) =>
      p === "weight"
        ? { ...prev, name: t.goals.presetNames.weight, kind: "target", unit: "kg", color: "lagoon", rate: "0.5", source: hasGarmin ? "garmin_weight" : "manual" }
        : { ...prev, name: t.goals.presetNames.savings, kind: "accumulate", unit: "€", color: "lime", targetValue: "100", period: "month", source: "manual", rate: "" },
    );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = v.kind === "target";
    const payload = {
      name: v.name,
      kind: v.kind,
      unit: v.unit,
      color: v.color,
      source: target ? v.source : "manual",
      startValue: target ? num(v.startValue) : null,
      targetValue: num(v.targetValue) ?? Number.NaN,
      rate: target ? num(v.rate) : null,
      period: target ? null : v.period,
      startDate: v.startDate,
      habitIds: v.habitIds,
    };
    start(async () => setResult((await saveGoal(goal?.id ?? null, payload)) ?? {}));
  };

  const habits = state.habits.filter((h) => h.status === "active" || v.habitIds.includes(h.id));

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="space-y-5">
        {!goal && (
          <Section title={t.goals.presets.title}>
            <div className="flex flex-wrap gap-2">
              <PresetButton onClick={() => preset("weight")} Icon={Scale} label={t.goals.presets.weight} />
              <PresetButton onClick={() => preset("savings")} Icon={PiggyBank} label={t.goals.presets.savings} />
            </div>
          </Section>
        )}

        <Section title={t.goals.kinds[v.kind]} hint={t.goals.kindHints[v.kind]}>
          <Segmented
            size="md"
            value={v.kind}
            onChange={(k) => set("kind", k)}
            options={[
              { value: "target", label: t.goals.kinds.target },
              { value: "accumulate", label: t.goals.kinds.accumulate },
            ]}
          />
          <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_140px]">
            <Field label={g.name} error={err.name}>
              <input className={input} value={v.name} maxLength={60} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label={g.unit} error={err.unit}>
              <input className={input} value={v.unit} maxLength={12} placeholder={g.unitPlaceholder} onChange={(e) => set("unit", e.target.value)} />
            </Field>
          </div>

          {v.kind === "target" ? (
            <>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <Field label={g.startValue} error={err.startValue}>
                  <input className={input} inputMode="decimal" value={v.startValue} onChange={(e) => set("startValue", e.target.value)} />
                </Field>
                <Field label={g.targetValue} error={err.targetValue}>
                  <input className={input} inputMode="decimal" value={v.targetValue} onChange={(e) => set("targetValue", e.target.value)} />
                </Field>
                <Field label={g.rate} error={err.rate}>
                  <input className={input} inputMode="decimal" value={v.rate} onChange={(e) => set("rate", e.target.value)} />
                </Field>
              </div>
              <p className="mt-2 text-xs text-muted">{g.rateHint}</p>
              {(hasGarmin || v.source === "garmin_weight") && (
                <div className="mt-5">
                  <span className={labelCls}>{g.source}</span>
                  <Segmented
                    size="md"
                    value={v.source}
                    onChange={(s) => set("source", s)}
                    options={[
                      { value: "manual", label: g.sources.manual },
                      { value: "garmin_weight", label: g.sources.garmin_weight },
                    ]}
                  />
                  {v.source === "garmin_weight" && <p className="mt-2 text-xs text-muted">{g.sourceHint}</p>}
                </div>
              )}
            </>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label={g.amount} error={err.targetValue}>
                <input className={input} inputMode="decimal" value={v.targetValue} onChange={(e) => set("targetValue", e.target.value)} />
              </Field>
              <div>
                <span className={labelCls}>{g.period}</span>
                <Segmented
                  size="md"
                  value={v.period}
                  onChange={(p) => set("period", p)}
                  options={[
                    { value: "week", label: g.periods.week },
                    { value: "month", label: g.periods.month },
                  ]}
                />
                {err.period && <span className="mt-1.5 block text-xs text-rose">{err.period}</span>}
              </div>
            </div>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={g.startDate} error={err.startDate}>
              <input type="date" className={input} value={v.startDate} max={today} onChange={(e) => set("startDate", e.target.value)} />
            </Field>
          </div>
        </Section>

        <Section title={g.habits} hint={g.habitsHint}>
          {habits.length === 0 ? (
            <p className="text-sm text-muted">{g.noHabits}</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {habits.map((h) => {
                const on = v.habitIds.includes(h.id);
                const c = BRAND_HEX[h.color];
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => set("habitIds", on ? v.habitIds.filter((x) => x !== h.id) : [...v.habitIds, h.id])}
                      className={cn("flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left text-sm transition", on ? "border-royal bg-royal/5" : "border-line-strong hover:bg-surface-2/60")}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl" style={{ background: `${c}1c`, color: c }}>
                        <HabitIcon name={h.icon} size={16} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{h.name}</span>
                      <span className={cn("grid h-5 w-5 place-items-center rounded-md border", on ? "border-royal bg-royal text-white" : "border-line-strong")}>{on && <Check size={13} strokeWidth={3} />}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      <aside className="space-y-5 lg:sticky lg:top-6">
        <Section title={g.color}>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(BRAND_HEX) as BrandColor[]).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={v.color === c}
                onClick={() => set("color", c)}
                className={cn("h-8 w-8 rounded-full ring-offset-2 ring-offset-surface transition", v.color === c && "ring-2 ring-text")}
                style={{ background: BRAND_HEX[c] }}
              />
            ))}
          </div>
        </Section>
        {result.error && (
          <p role="alert" className="rounded-2xl bg-rose/10 px-4 py-3 text-sm text-rose">
            {result.error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-royal font-semibold text-white shadow-[0_12px_28px_-12px_rgb(36_99_235/0.8)] transition hover:bg-[#1f57d6] disabled:opacity-70"
        >
          {pending ? <LoaderCircle size={18} className="animate-spin" /> : goal ? g.save : g.create}
        </button>
        <Link href={goal ? `/goals/${goal.id}` : "/goals"} className="block text-center text-sm font-medium text-muted hover:text-text">
          {g.cancel}
        </Link>
      </aside>
    </form>
  );
}

/* ------------------------------------------------------------------ pieces */

const input =
  "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15 disabled:opacity-60";
const labelCls = "mb-2 block text-xs font-semibold text-muted";

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4">
        <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
      {error && <span className="mt-1.5 block text-xs text-rose">{error}</span>}
    </label>
  );
}

function PresetButton({ onClick, Icon, label }: { onClick: () => void; Icon: typeof Scale; label: string }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-medium transition hover:bg-surface-3">
      <Icon size={16} className="text-muted" /> {label}
    </button>
  );
}
