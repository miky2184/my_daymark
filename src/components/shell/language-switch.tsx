"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useTransition, type KeyboardEvent } from "react";
import { changeLocale } from "@/lib/i18n/actions";
import { useI18n } from "@/lib/i18n/client";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config";
import { cn } from "@/lib/utils";

/**
 * Segmented language picker (matches ThemeSwitch). Signed in, the choice is saved on the
 * account (every device); signed out, only on this device (cookie). Languages are listed by
 * their native names.
 */
export function LanguageSwitch({ className, labelledBy }: { className?: string; labelledBy?: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(locale);
  const refs = useRef<Partial<Record<Locale, HTMLButtonElement | null>>>({});

  const choose = (l: Locale) => {
    if (pending || l === shown) return;
    start(async () => {
      setShown(l);
      const res = await changeLocale(l);
      if (res.ok) router.refresh();
    });
  };

  // Radio-group keyboard pattern: arrows move the selection.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step || pending) return;
    e.preventDefault();
    const next = LOCALES[(LOCALES.indexOf(shown) + step + LOCALES.length) % LOCALES.length];
    refs.current[next]?.focus();
    choose(next);
  };

  return (
    <div
      role="radiogroup"
      aria-label={labelledBy ? undefined : t.common.language}
      aria-labelledby={labelledBy}
      aria-busy={pending || undefined}
      className={cn("inline-flex rounded-full bg-surface-2 p-0.5 transition-opacity", pending && "opacity-70", className)}
    >
      {LOCALES.map((l) => {
        const checked = shown === l;
        return (
          <button
            key={l}
            ref={(el) => {
              refs.current[l] = el;
            }}
            type="button"
            role="radio"
            lang={l}
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => choose(l)}
            onKeyDown={onKeyDown}
            className={cn(
              "h-7 rounded-full px-3 text-xs font-medium transition-all",
              checked ? "bg-surface text-text shadow-sm" : "text-subtle hover:text-text",
            )}
          >
            {LOCALE_NAMES[l]}
          </button>
        );
      })}
    </div>
  );
}
