"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/components/pwa/sign-out-button";
import { Logo } from "@/components/brand/logo";
import { useAppStore } from "@/lib/client/store";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { DESKTOP_NAV } from "./nav";
import { ThemeSwitch } from "./theme";

export function Sidebar() {
  const pathname = usePathname();
  const { state, sync } = useAppStore();
  const { t } = useI18n();

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface/60 px-4 py-6 backdrop-blur-xl lg:flex">
      <Link href="/today" className="px-2">
        <Logo payoff={t.common.tagline} />
      </Link>

      <nav className="mt-10 flex flex-col gap-1" aria-label={t.shell.mainNav}>
        {DESKTOP_NAV.map(({ href, label, Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-royal/10 text-royal dark:bg-royal/15 dark:text-[#7da3ff]" : "text-muted hover:bg-surface-2 hover:text-text",
              )}
            >
              {active && <span className="absolute -left-4 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-royal" />}
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
              {t.shell.nav[label]}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-4">
        {state.isDemo && (
          <div className="rounded-2xl border border-dashed border-amber/50 bg-amber/5 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber">{t.shell.demoTitle}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">{t.shell.demoBody}</p>
          </div>
        )}
        <SyncBadge status={sync.status} pending={sync.pending} />
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <div className="daymark-gradient grid h-9 w-9 place-items-center rounded-full font-display text-sm font-semibold text-white">
              {state.displayName.slice(0, 1)}
            </div>
            <div className="leading-tight">
              <p className="text-sm font-medium">{state.displayName}</p>
              <SignOutButton iconSize={11} className="text-[11px] text-subtle hover:text-rose" />
            </div>
          </div>
          <ThemeSwitch />
        </div>
      </div>
    </aside>
  );
}

function SyncBadge({ status, pending }: { status: string; pending: number }) {
  const { t } = useI18n();
  if (status === "idle" && pending === 0) return null;
  const label = status === "offline" ? t.shell.syncOffline(pending) : status === "error" ? t.shell.syncRetrying : t.common.saving;
  return (
    <p className="flex items-center gap-2 px-2 text-[11px] text-muted" role="status">
      <span className={cn("h-1.5 w-1.5 rounded-full", status === "offline" || status === "error" ? "bg-amber" : "animate-pulse bg-royal")} />
      {label}
    </p>
  );
}
