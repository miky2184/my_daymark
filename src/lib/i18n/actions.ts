"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { setUserLocale } from "@/lib/services/users";
import { isLocale } from "./config";
import { writeLocaleCookie } from "./server";

/** Persists the language: on the account when signed in (every device), and on this device. */
export async function changeLocale(locale: string): Promise<{ ok: boolean }> {
  if (!isLocale(locale)) return { ok: false };
  const user = await getCurrentUser();
  if (user) await setUserLocale(db, user.id, locale);
  await writeLocaleCookie(locale);
  revalidatePath("/", "layout");
  return { ok: true };
}
