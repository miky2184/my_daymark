"use client";

import { BackLink } from "@/components/ui/back-link";
import { useI18n } from "@/lib/i18n/client";

export function NewHabitHeader() {
  const { t } = useI18n();
  return (
    <>
      <BackLink href="/habits" label={t.habits.title} />
      <h1 className="px-1 font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.habits.newHabit}</h1>
    </>
  );
}
