"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { addDays, todayIn } from "@/lib/domain/dates";
import {
  aggregatedDatesFrom,
  archiveHabit,
  createCategory,
  createHabit,
  deleteHabit,
  NotFoundError,
  pauseHabit,
  resumeHabit,
  unarchiveHabit,
  updateHabit,
} from "@/lib/services/habits";
import { getI18n } from "@/lib/i18n/server";
import { recomputeHabitDays } from "@/lib/services/tracking";
import { categoryInputSchema, habitErrorMap, habitSchema, type HabitInput } from "@/lib/validation/habit";

export interface HabitFormState {
  error?: string;
  fieldErrors?: Partial<Record<keyof HabitInput | string, string>>;
}

function fieldErrors(issues: z.core.$ZodIssue[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}

/** Layout holds the tracking data: refresh it for every route. */
function refreshAll() {
  revalidatePath("/", "layout");
}

export async function saveHabit(habitId: string | null, input: unknown, applyFrom: "today" | "tomorrow" = "today"): Promise<HabitFormState> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = habitSchema(t).safeParse(input, { error: habitErrorMap(t) });
  if (!parsed.success) return { error: t.common.invalidInput, fieldErrors: fieldErrors(parsed.error.issues) };
  const today = todayIn(user.timezone);
  let id = habitId;
  try {
    if (!habitId) {
      id = await createHabit(db, user.id, parsed.data);
    } else {
      const from = applyFrom === "tomorrow" ? addDays(today, 1) : today;
      const { recomputeFrom } = await updateHabit(db, user.id, habitId, parsed.data, from);
      if (recomputeFrom) {
        const dates = await aggregatedDatesFrom(db, habitId, recomputeFrom);
        await recomputeHabitDays(db, user, habitId, dates, today);
      }
    }
  } catch (e) {
    if (e instanceof NotFoundError) return { error: e.entity === "category" ? t.habits.errors.categoryNotFound : t.habits.errors.notFound };
    throw e;
  }
  refreshAll();
  redirect(`/habits/${id}`);
}

const idSchema = z.string().uuid();

export async function setHabitStatus(habitId: string, action: "pause" | "resume" | "archive" | "unarchive") {
  const user = await requireUser();
  const id = idSchema.parse(habitId);
  const today = todayIn(user.timezone);
  if (action === "pause") await pauseHabit(db, user.id, id, today);
  if (action === "resume") await resumeHabit(db, user.id, id, today);
  if (action === "archive") await archiveHabit(db, user.id, id, today);
  if (action === "unarchive") await unarchiveHabit(db, user.id, id);
  refreshAll();
}

export async function removeHabit(habitId: string) {
  const user = await requireUser();
  await deleteHabit(db, user.id, idSchema.parse(habitId));
  refreshAll();
  redirect("/habits");
}

export async function addCategory(input: unknown): Promise<{ id?: string; error?: string }> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) return { error: t.habits.errors.categoryName };
  try {
    const id = await createCategory(db, user.id, parsed.data);
    refreshAll();
    return { id };
  } catch {
    return { error: t.habits.errors.categoryExists };
  }
}
