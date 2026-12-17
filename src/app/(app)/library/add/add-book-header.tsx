"use client";

import { BackLink } from "@/components/ui/back-link";
import { useI18n } from "@/lib/i18n/client";

export function AddBookHeader() {
  const { t } = useI18n();
  return (
    <>
      <BackLink href="/library" label={t.library.nav} />
      <header className="px-1">
        <h1 className="font-display text-[28px] font-semibold tracking-tight sm:text-4xl">{t.library.add.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.library.add.subtitle}</p>
      </header>
    </>
  );
}
