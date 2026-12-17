"use client";

import { BackLink } from "@/components/ui/back-link";
import { useI18n } from "@/lib/i18n/client";

export function BookBackLink() {
  const { t } = useI18n();
  return <BackLink href="/library" label={t.library.nav} />;
}
