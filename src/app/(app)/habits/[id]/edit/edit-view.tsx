"use client";

import { useParams } from "next/navigation";
import { HabitForm } from "@/components/habits/habit-form";
import { BackLink } from "@/components/ui/back-link";
import { useAppStore } from "@/lib/client/store";
import { useI18n } from "@/lib/i18n/client";
import { HabitNotFound } from "../habit-detail";

export function EditHabitView() {
  const { id } = useParams<{ id: string }>();
  const { state } = useAppStore();
  const { t } = useI18n();
  const habit = state.habits.find((h) => h.id === id);
  if (!habit) return <HabitNotFound />;
  return (
    <div className="space-y-5">
      <BackLink href={`/habits/${habit.id}`} label={habit.name} />
      <h1 className="px-1 font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.habits.editHabit}</h1>
      <HabitForm key={habit.id + (habit.versions?.length ?? 0)} habit={habit} />
    </div>
  );
}
