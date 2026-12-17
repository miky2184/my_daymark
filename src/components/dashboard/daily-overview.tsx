"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HabitIcon } from "@/components/habits/icon";
import { MiniRing } from "@/components/tracking/mini-ring";
import type { DaySummary } from "@/lib/domain/scoring";
import { BRAND_HEX } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import { ProgressRing } from "./progress-ring";

export function DailyOverview({ summary }: { summary: DaySummary }) {
  const { t, f } = useI18n();
  const score = summary.score ?? 0;
  const remaining = summary.perHabit.filter((p) => p.counted && p.ratio < 1);
  const stats = [
    { label: t.dashboard.habitsToday, value: summary.scheduled },
    { label: t.dashboard.completed, value: summary.completed },
    { label: t.dashboard.remaining, value: summary.scheduled - summary.completed },
  ];
  return (
    <section className="card relative flex flex-col gap-6 overflow-hidden p-6 sm:flex-row sm:items-center">
      <div className="daymark-gradient pointer-events-none absolute -bottom-32 -left-20 h-72 w-72 rounded-full opacity-[0.10] blur-3xl" />
      <div className="relative mx-auto sm:mx-0">
        <ProgressRing ratio={score} size={208} stroke={18}>
          <div>
            <p className="font-display text-5xl font-semibold leading-none tracking-tight tabular-nums">
              {Math.round(score * 100)}
              <span className="text-xl text-subtle">%</span>
            </p>
            <p className="mt-2 text-xs font-medium uppercase tracking-[0.16em] text-muted">{t.dashboard.ofToday}</p>
          </div>
        </ProgressRing>
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="grid grid-cols-3 gap-2">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl bg-surface-2/70 px-3 py-3">
              <p className="font-display text-2xl font-semibold tabular-nums">{f.int(s.value)}</p>
              <p className="text-[11px] text-muted">{s.label}</p>
            </div>
          ))}
        </div>
        <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-subtle">{t.dashboard.stillOpen}</p>
        <div className="flex flex-wrap gap-1.5">
          {remaining.length === 0 && <span className="text-gradient text-sm font-semibold">{t.dashboard.allDone}</span>}
          {remaining.map(({ habit, ratio }) => {
            const color = BRAND_HEX[habit.color];
            return (
              <span key={habit.id} className="flex items-center gap-1.5 rounded-full border border-line py-1 pl-1 pr-2.5 text-xs font-medium">
                <span className="relative grid place-items-center">
                  <MiniRing ratio={ratio} color={color} size={22} stroke={2.5} />
                  <HabitIcon name={habit.icon} size={10} className="absolute" style={{ color }} />
                </span>
                {habit.name}
              </span>
            );
          })}
        </div>
        <Link href="/today" className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-royal px-4 py-2 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgb(36_99_235/0.7)] transition hover:gap-2.5">
          {t.dashboard.trackToday} <ArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}
