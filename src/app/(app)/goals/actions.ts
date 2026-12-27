"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { getI18n } from "@/lib/i18n/server";
import { addGoalEntry, createGoal, deleteGoal, deleteGoalEntry, setGoalStatus, updateGoal } from "@/lib/services/goals";
import { NotFoundError } from "@/lib/services/habits";
import { goalEntrySchema, goalSchema } from "@/lib/validation/goal";

export interface GoalFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

const id = z.string().uuid();

function refresh() {
  revalidatePath("/goals", "layout");
}

function fieldErrors(issues: z.core.$ZodIssue[], fallback: string) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0] ?? "form")] ??= i.code === "custom" || i.message.length < 80 ? i.message : fallback;
  return out;
}

/** Create (no goalId) or update a goal; on success goes to its page. */
export async function saveGoal(goalId: string | null, input: unknown): Promise<GoalFormState> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = goalSchema(t).safeParse(input);
  if (!parsed.success) return { error: t.goals.errors.checkDetails, fieldErrors: fieldErrors(parsed.error.issues, t.goals.errors.invalid) };
  let target = goalId;
  try {
    if (goalId) await updateGoal(db, user.id, id.parse(goalId), parsed.data);
    else target = await createGoal(db, user.id, parsed.data);
  } catch (e) {
    if (e instanceof NotFoundError) return { error: t.goals.errors.notFound };
    throw e;
  }
  refresh();
  redirect(`/goals/${target}`);
}

export async function addEntry(goalId: string, input: unknown): Promise<GoalFormState> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = goalEntrySchema.safeParse(input);
  if (!parsed.success) return { error: t.goals.errors.invalidValue };
  try {
    await addGoalEntry(db, user.id, id.parse(goalId), parsed.data);
  } catch (e) {
    if (e instanceof NotFoundError) return { error: t.goals.errors.notFound };
    throw e;
  }
  refresh();
  return {};
}

export async function removeEntry(entryId: string): Promise<GoalFormState> {
  const user = await requireUser();
  await deleteGoalEntry(db, user.id, id.parse(entryId));
  refresh();
  return {};
}

export async function setArchived(goalId: string, archived: boolean): Promise<GoalFormState> {
  const user = await requireUser();
  const { t } = await getI18n();
  try {
    await setGoalStatus(db, user.id, id.parse(goalId), archived ? "archived" : "active");
  } catch (e) {
    if (e instanceof NotFoundError) return { error: t.goals.errors.notFound };
    throw e;
  }
  refresh();
  return {};
}

export async function removeGoal(goalId: string) {
  const user = await requireUser();
  await deleteGoal(db, user.id, id.parse(goalId));
  refresh();
  redirect("/goals");
}
