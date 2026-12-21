import { z } from "zod";

/** Validated configuration. Secrets only ever come from the environment. */
const schema = z.object({
  DATABASE_URL: z.string().url(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Set to "false" only when serving plain http on a trusted LAN. */
  COOKIE_SECURE: z.enum(["true", "false"]).optional(),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  APP_TIMEZONE: z.string().default("Europe/Rome"),
  /** Garmin sync (optional): shared secret with the garmin service, and the account it belongs to. */
  GARMIN_SYNC_TOKEN: z.string().optional(),
  GARMIN_DAYMARK_EMAIL: z.string().optional(),
  /** Web Push (optional): generate with `npx web-push generate-vapid-keys`. */
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  /** Contact for push services: the app's https URL or a mailto: address. */
  VAPID_SUBJECT: z.string().default("mailto:daymark@localhost"),
  GARMIN_SERVICE_URL: z.string().url().default("http://garmin:8000"),
  /** Google Health sync (optional, Fitbit/Pixel): OAuth "Desktop" client and the token from scripts/google-health-auth.ts. */
  GOOGLE_HEALTH_CLIENT_ID: z.string().optional(),
  GOOGLE_HEALTH_CLIENT_SECRET: z.string().optional(),
  GOOGLE_HEALTH_REFRESH_TOKEN: z.string().optional(),
  GOOGLE_HEALTH_DAYMARK_EMAIL: z.string().optional(),
  /** Background wearable sync every N minutes (at least 15); 0 turns it off. */
  WEARABLE_SYNC_MINUTES: z.coerce.number().int().min(0).max(720).default(30),
});

let cached: z.infer<typeof schema> | null = null;

export function env() {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
    }
    cached = parsed.data;
  }
  return cached;
}

export function cookieSecure() {
  const e = env();
  return e.COOKIE_SECURE ? e.COOKIE_SECURE === "true" : e.NODE_ENV === "production";
}
