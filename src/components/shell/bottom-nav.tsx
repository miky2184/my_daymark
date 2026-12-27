"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { MOBILE_NAV } from "./nav";

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useI18n();
  return (
    <nav
      aria-label={t.shell.mainNav}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[var(--glass)] pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {MOBILE_NAV.map(({ href, label, Icon }) => {
          // Goals live under the Habits tab on phones (switch pills at the top of both pages).
          const active = pathname.startsWith(href) || (href === "/habits" && pathname.startsWith("/goals"));
          return (
            <li key={href}>
              <Link
                href={href}
                className={cn(
                  "flex flex-col items-center gap-1 pb-2 pt-2.5 text-[10.5px] font-medium transition-colors",
                  active ? "text-royal dark:text-[#7da3ff]" : "text-subtle",
                )}
              >
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition-all", active && "bg-royal/12 dark:bg-royal/20")}>
                  <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
                </span>
                {t.shell.nav[label]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
