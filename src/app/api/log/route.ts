import { type NextRequest } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db/client";
import { userFromApiToken } from "@/lib/services/api-tokens";
import { quickLog } from "@/lib/services/quick-log";

/**
 * Log one thing for today from outside the app (iOS Shortcuts, Siri, scripts).
 * Auth: `Authorization: Bearer <personal token>` (Settings → Shortcuts); no cookies, so no CSRF.
 * Body (JSON or form): { habit: id or name, amount?, slot?, state? }.
 * Answers in plain text, in the account's language, ready for a "Show Notification" action.
 */
const body = z.object({
  habit: z.string().trim().min(1).max(80),
  amount: z.coerce.number().positive().max(100_000).optional(),
  slot: z.string().trim().min(1).max(40).optional(),
  state: z.enum(["kept", "violated"]).optional(),
});

const text = (message: string, status: number) => new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

async function readBody(req: NextRequest): Promise<unknown> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    return form ? Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" && v !== "" ? v : undefined])) : null;
  }
  return req.json().catch(() => null);
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimit(`api-log:${ip}`, 60, 60_000).ok) return text("Too many requests", 429);

  const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const user = token ? await userFromApiToken(db, token) : null;
  // Tokens carry 256 random bits: the per-address limit above is all guessing needs.
  if (!user) return text("Token non valido / Invalid token", 401);

  const parsed = body.safeParse(await readBody(req));
  if (!parsed.success) return text(user.locale === "it" ? "Richiesta non valida: serve almeno il campo habit." : "Invalid request: the habit field is required.", 400);
  try {
    const r = await quickLog(db, user, parsed.data);
    return text(r.message, r.status);
  } catch (e) {
    console.error("[api/log] failed", e);
    return text(user.locale === "it" ? "Errore del server, riprova." : "Server error, try again.", 500);
  }
}
