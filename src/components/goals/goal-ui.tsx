"use client";

import Link from "next/link";
import type { TargetState } from "@/lib/domain/goals";
import { useI18n } from "@/lib/i18n/client";
import type { Format } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

/** A value with its unit, at most two decimals: "82,4 kg", "100 €". */
export function fmtValue(f: Format, v: number, unit: string) {
  return `${f.number(v, { maximumFractionDigits: 2 })} ${unit}`.trim();
}

/** Signed change per week: "−0,6 kg". */
export function fmtDelta(f: Format, v: number, unit: string) {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtValue(f, Math.abs(v), unit)}`;
}

const STATE_CLS: Record<TargetState | "met" | "open", string> = {
  done: "bg-lime/15 text-[#4f7f08] dark:text-lime",
  met: "bg-lime/15 text-[#4f7f08] dark:text-lime",
  on_track: "bg-royal/10 text-royal",
  behind: "bg-amber/15 text-[#a15c00] dark:text-amber",
  no_pace: "bg-surface-2 text-muted",
  no_data: "bg-surface-2 text-muted",
  open: "bg-surface-2 text-muted",
};

/** State pill: colour plus words, never colour alone. */
export function StateChip({ state, label }: { state: keyof typeof STATE_CLS; label: string }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold", STATE_CLS[state])}>{label}</span>;
}

export function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(value > 0 ? 2 : 0, value * 100)}%`, background: color }} />
    </div>
  );
}

/** Habits / Goals switch on small screens, where the bottom bar has no room for both. */
export function HabitsGoalsTabs({ current }: { current: "habits" | "goals" }) {
  const { t } = useI18n();
  const item = (href: string, key: "habits" | "goals") => (
    <Link
      href={href}
      aria-current={current === key ? "page" : undefined}
      className={cn("rounded-full px-3.5 py-1.5 text-xs font-medium transition-all", current === key ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text")}
    >
      {t.goals.tabs[key]}
    </Link>
  );
  return (
    <nav className="inline-flex rounded-full bg-surface-2 p-0.5 lg:hidden">
      {item("/habits", "habits")}
      {item("/goals", "goals")}
    </nav>
  );
}
