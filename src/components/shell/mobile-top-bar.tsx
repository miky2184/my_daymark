"use client";

import { LogoMark, Wordmark } from "@/components/brand/logo";
import { ThemeSwitch } from "./theme";

export function MobileTopBar() {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-[var(--glass)] px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+10px)] backdrop-blur-xl lg:hidden">
      <span className="flex items-center gap-2">
        <LogoMark size={28} />
        <Wordmark className="text-lg" />
      </span>
      <ThemeSwitch />
    </header>
  );
}
