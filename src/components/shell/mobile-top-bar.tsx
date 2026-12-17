"use client";

import { Zap } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { ThemeSwitch } from "./theme";

export function MobileTopBar() {
  const { t } = useI18n();
  const here = usePathname() === "/quick";
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-[var(--glass)] px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+10px)] backdrop-blur-xl lg:hidden">
      <span className="flex items-center gap-2">
        <LogoMark size={28} />
        <Wordmark className="text-lg" />
      </span>
      <span className="flex items-center gap-2">
        {/* One tap to quick log on every phone (iOS has no Home Screen icon shortcuts). */}
        <Link
          href="/quick"
          aria-current={here ? "page" : undefined}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition",
            here ? "bg-royal text-white" : "bg-surface-2 text-text hover:bg-surface-3",
          )}
        >
          <Zap size={14} aria-hidden />
          {t.shell.nav.quick}
        </Link>
        <ThemeSwitch />
      </span>
    </header>
  );
}
