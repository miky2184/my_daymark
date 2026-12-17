"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DUMMY_HASH, verifyPassword } from "@/lib/auth/password";
import { rateLimit, resetRateLimit } from "@/lib/auth/rate-limit";
import { createSession, destroyCurrentSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { getI18n, writeLocaleCookie } from "@/lib/i18n/server";
import { findUserByEmail, getUserLocale } from "@/lib/services/users";

export interface LoginState {
  error?: string;
  email?: string;
}

const schema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(200),
  next: z.string().max(200).optional(),
});

/** Only same-site relative paths, never "//evil.com". */
function safeNext(next?: string) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/today";
}

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = schema.safeParse({ email: form.get("email"), password: form.get("password"), next: form.get("next") ?? undefined });
  const email = String(form.get("email") ?? "").slice(0, 200);
  const { t } = await getI18n();
  if (!parsed.success) return { error: t.auth.errors.missing, email };

  const h = await headers();
  // The proxy sets X-Real-IP and appends the peer to X-Forwarded-For; earlier entries come from the client.
  const ip = h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  const key = `${ip}|${parsed.data.email.toLowerCase()}`;
  const perAccount = rateLimit(`login:${key}`, 5, 15 * 60_000);
  const perIp = rateLimit(`login-ip:${ip}`, 30, 15 * 60_000);
  // Independent of the (spoofable) forwarded IP: caps guessing on one account from anywhere.
  const perEmail = rateLimit(`login-email:${parsed.data.email.toLowerCase()}`, 20, 15 * 60_000);
  if (!perAccount.ok || !perIp.ok || !perEmail.ok) {
    const wait = Math.max(perAccount.retryAfterSec, perIp.retryAfterSec, perEmail.retryAfterSec);
    return { error: t.auth.errors.tooMany(Math.ceil(wait / 60)), email };
  }

  const user = await findUserByEmail(db, parsed.data.email);
  const ok = await verifyPassword(user?.passwordHash ?? DUMMY_HASH, parsed.data.password);
  if (!user || !ok) return { error: t.auth.errors.mismatch, email };

  resetRateLimit(`login:${key}`);
  resetRateLimit(`login-email:${parsed.data.email.toLowerCase()}`);
  await createSession(user.id, h.get("user-agent"));
  // The account's language wins after sign-in; the cookie keeps signed-out pages in step with it.
  await writeLocaleCookie(await getUserLocale(db, user.id));
  redirect(safeNext(parsed.data.next));
}

export async function logout() {
  await destroyCurrentSession();
  redirect("/login");
}
