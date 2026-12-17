/** Languages the UI ships in. Add one here, add its messages, and the type system lists every missing string. */
export const LOCALES = ["en", "it"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** Readable by the client (offline page, update banner); holds nothing sensitive. */
export const LOCALE_COOKIE = "daymark_locale";
export const LOCALE_COOKIE_MAX_AGE = 400 * 24 * 60 * 60; // the browser maximum

/** Native names: shown as-is in the picker so anyone can find their language. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", it: "Italiano" };

/** BCP 47 tags for Intl, and what user_settings.locale stores. */
const INTL_TAGS: Record<Locale, string> = { en: "en-GB", it: "it-IT" };
export const intlTag = (l: Locale) => INTL_TAGS[l];

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Accepts "it", "it-IT", "it_IT" … ; anything unknown falls back to the default. */
export function normalizeLocale(v: string | null | undefined): Locale {
  const base = (v ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return isLocale(base) ? base : DEFAULT_LOCALE;
}

/** First supported language in an Accept-Language header, honouring q-values. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.trim().slice(2) ?? 1);
      return { base: tag.trim().toLowerCase().split("-")[0], q: Number.isFinite(q) ? q : 0 };
    })
    .filter((x) => x.q > 0)
    .sort((a, b) => b.q - a.q);
  return ranked.find((x) => isLocale(x.base))?.base as Locale | undefined ?? DEFAULT_LOCALE;
}
