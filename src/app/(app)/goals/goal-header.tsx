"use client";

import { BackLink } from "@/components/ui/back-link";
import { useI18n } from "@/lib/i18n/client";

/** Back link (to the list, or to the goal) plus an optional page heading. */
export function GoalHeader({ backTo, heading }: { backTo?: string; heading?: "newGoal" | "editGoal" }) {
  const { t } = useI18n();
  return (
    <>
      <BackLink href={backTo ?? "/goals"} label={backTo ? t.goals.detailTitle : t.goals.title} />
      {heading && <h1 className="px-1 font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.goals[heading]}</h1>}
    </>
  );
}

export function GoalNotFound() {
  const { t } = useI18n();
  return <p className="card p-6 text-sm text-muted">{t.goals.errors.notFound}</p>;
}
