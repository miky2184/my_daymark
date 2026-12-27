"use client";

import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { fmtValue, HabitsGoalsTabs, ProgressBar, StateChip } from "@/components/goals/goal-ui";
import { Segmented } from "@/components/ui/segmented";
import { useAppStore } from "@/lib/client/store";
import { accumulateProgress, targetProgress, type GoalStatus } from "@/lib/domain/goals";
import type { ISODate } from "@/lib/domain/dates";
import { BRAND_HEX } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/client";
import type { GoalWithEntries } from "@/lib/services/goals";

export function GoalsView({ goals }: { goals: GoalWithEntries[] }) {
  const { t } = useI18n();
  const { today } = useAppStore();
  const [status, setStatus] = useState<GoalStatus>("active");
  const list = goals.filter((g) => g.status === status);
  const count = (s: GoalStatus) => goals.filter((g) => g.status === s).length;

  return (
    <div className="space-y-6">
      <HabitsGoalsTabs current="goals" />
      <header className="flex flex-wrap items-end justify-between gap-4 px-1">
        <div>
          <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.goals.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.goals.subtitle}</p>
        </div>
        <Link href="/goals/new" className="inline-flex h-11 items-center gap-1.5 rounded-full bg-royal px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-10px_rgb(36_99_235/0.8)] transition hover:bg-[#1f57d6]">
          <Plus size={17} strokeWidth={2.5} /> {t.goals.newGoal}
        </Link>
      </header>

      {count("archived") > 0 && (
        <Segmented
          size="md"
          value={status}
          onChange={setStatus}
          options={[
            { value: "active", label: `${t.goals.active} · ${count("active")}` },
            { value: "archived", label: `${t.goals.archived} · ${count("archived")}` },
          ]}
        />
      )}

      {list.length === 0 ? (
        <p className="card p-6 text-sm text-muted">{status === "active" ? t.goals.empty : t.goals.archivedEmpty}</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((g) => (
            <li key={g.id}>
              <GoalCard goal={g} today={today} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GoalCard({ goal: g, today }: { goal: GoalWithEntries; today: ISODate }) {
  const { t, f } = useI18n();
  const color = BRAND_HEX[g.color];
  let chip: React.ReactNode, big: string, sub: string, progress: number;
  if (g.kind === "target") {
    const p = targetProgress(g, g.entries, today);
    chip = <StateChip state={p.state} label={t.goals.state[p.state]} />;
    big = p.current == null ? "—" : fmtValue(f, p.current, g.unit);
    sub = p.remaining ? `${t.goals.of(fmtValue(f, g.targetValue, g.unit))} · ${t.goals.toGo(fmtValue(f, p.remaining, g.unit))}` : t.goals.of(fmtValue(f, g.targetValue, g.unit));
    progress = p.progress;
  } else {
    const p = accumulateProgress(g, g.entries, today);
    chip = <StateChip state={p.current.met ? "met" : "open"} label={p.current.met ? t.goals.state.done : t.goals.daysLeft(p.daysLeft)} />;
    big = fmtValue(f, p.current.total, g.unit);
    sub = `${t.goals.of(fmtValue(f, g.targetValue, g.unit))} · ${t.goals.thisPeriod[g.period ?? "month"].toLowerCase()}`;
    progress = p.progress;
  }
  return (
    <Link href={`/goals/${g.id}`} className="card group block p-5 transition-colors hover:bg-surface-2/40">
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 items-center gap-2 font-medium">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
          <span className="truncate">{g.name}</span>
        </p>
        {chip}
      </div>
      <p className="mt-4 font-display text-3xl font-semibold tabular-nums tracking-tight">{big}</p>
      <p className="mt-1 text-xs text-muted">{sub}</p>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex-1">
          <ProgressBar value={progress} color={color} />
        </div>
        <span className="text-xs font-semibold tabular-nums text-muted">{Math.round(progress * 100)}%</span>
        <ChevronRight size={16} className="text-subtle transition group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}
