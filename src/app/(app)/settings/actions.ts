"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { verifyPassword } from "@/lib/auth/password";
import { revokeSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { getI18n } from "@/lib/i18n/server";
import { createApiToken, revokeApiToken, TooManyTokensError } from "@/lib/services/api-tokens";
import { setReminderSettings } from "@/lib/services/notifications";
import { findUserByEmail, setPassword, updateProfile } from "@/lib/services/users";

export interface FormResult {
  ok?: boolean;
  error?: string;
}

type T = Awaited<ReturnType<typeof getI18n>>["t"];

const profileSchema = (t: T) =>
  z.object({
    displayName: z.string(t.settings.errors.displayName).trim().min(1, t.settings.errors.displayName).max(40, t.settings.errors.displayName),
    timezone: z
      .string(t.settings.errors.timezone)
      .refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz) || tz === "UTC", t.settings.errors.timezone),
  });

export async function saveProfile(_: FormResult, form: FormData): Promise<FormResult> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = profileSchema(t).safeParse({ displayName: form.get("displayName"), timezone: form.get("timezone") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t.common.invalidInput };
  await updateProfile(db, user.id, parsed.data);
  revalidatePath("/", "layout");
  return { ok: true };
}

const passwordSchema = (t: T) =>
  z
    .object({
      current: z.string(t.settings.errors.currentRequired).min(1, t.settings.errors.currentRequired),
      next: z.string(t.settings.errors.tooShort).min(10, t.settings.errors.tooShort).max(200, t.settings.errors.tooLong),
      confirm: z.string(t.settings.errors.mismatch),
    })
    .refine((v) => v.next === v.confirm, { message: t.settings.errors.mismatch, path: ["confirm"] });

export async function changePassword(_: FormResult, form: FormData): Promise<FormResult> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = passwordSchema(t).safeParse({ current: form.get("current"), next: form.get("next"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t.common.invalidInput };
  const row = await findUserByEmail(db, user.email);
  if (!row || !(await verifyPassword(row.passwordHash, parsed.data.current))) return { error: t.settings.errors.currentWrong };
  await setPassword(db, user.id, parsed.data.next);
  return { ok: true };
}

export async function endSession(sessionId: string) {
  const user = await requireUser();
  await revokeSession(user.id, z.string().uuid().parse(sessionId));
  revalidatePath("/settings");
}

const remindersSchema = z.object({
  evening: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]),
  summaryPush: z.boolean(),
});

export async function saveReminderSettings(input: { evening: string; summaryPush: boolean }): Promise<FormResult> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = remindersSchema.safeParse(input);
  if (!parsed.success) return { error: t.common.invalidInput };
  await setReminderSettings(db, user.id, { evening: parsed.data.evening || null, summaryPush: parsed.data.summaryPush });
  return { ok: true };
}

/** Returns the new token once: only its hash is stored. */
export async function createShortcutToken(name: string): Promise<{ token?: string; error?: string }> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = z.string().trim().min(1).max(40).safeParse(name);
  if (!parsed.success) return { error: t.common.invalidInput };
  try {
    const token = await createApiToken(db, user.id, parsed.data);
    revalidatePath("/settings");
    return { token };
  } catch (e) {
    if (e instanceof TooManyTokensError) return { error: t.shortcuts.tooMany };
    throw e;
  }
}

export async function revokeShortcutToken(id: string) {
  const user = await requireUser();
  await revokeApiToken(db, user.id, z.string().uuid().parse(id));
  revalidatePath("/settings");
}
