import "server-only";
import { cookies, headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/current-user";
import { cookieSecure } from "@/lib/env";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, isLocale, localeFromAcceptLanguage, type Locale } from "./config";
import { getFormat } from "./format";
import { getMessages } from "./messages";

/** Signed out: the device's choice (cookie), else the browser's languages. */
export async function requestLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  return localeFromAcceptLanguage((await headers()).get("accept-language"));
}

/** Signed in: the account's language (user_settings.locale), so it follows the user to every device. */
export async function getLocale(): Promise<Locale> {
  const user = await getCurrentUser();
  return user ? user.locale : requestLocale();
}

export function i18nFor(locale: Locale) {
  return { locale, t: getMessages(locale), f: getFormat(locale) };
}

/** For Server Components, Server Actions and generateMetadata (request-time: reads cookies). */
export async function getI18n() {
  return i18nFor(await getLocale());
}

/** Remembers the language on this device (also for signed-out pages). Not a Server Action. */
export async function writeLocaleCookie(locale: Locale) {
  (await cookies()).set(LOCALE_COOKIE, locale, {
    httpOnly: false, // read by the static offline page; not sensitive
    secure: cookieSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE,
  });
}
