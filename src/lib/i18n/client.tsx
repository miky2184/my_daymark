"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, normalizeLocale, type Locale } from "./config";
import { getFormat } from "./format";
import { getMessages } from "./messages";

const LocaleContext = createContext<Locale | null>(null);

/** Provides the language to client components and keeps <html lang> in step with it. */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

const noopSubscribe = () => () => {};
function cookieLocale(): Locale {
  const m = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
  return normalizeLocale(m?.[1]);
}

/**
 * Messages (`t`) and formatters (`f`) for the current language. Outside a provider
 * (static pages such as /offline, banners in the root layout) it reads the locale cookie
 * after hydration, so server and client markup still match.
 */
export function useI18n() {
  const fromContext = useContext(LocaleContext);
  const fromCookie = useSyncExternalStore(noopSubscribe, cookieLocale, () => DEFAULT_LOCALE);
  const locale = fromContext ?? fromCookie;
  return useMemo(() => ({ locale, t: getMessages(locale), f: getFormat(locale) }), [locale]);
}
