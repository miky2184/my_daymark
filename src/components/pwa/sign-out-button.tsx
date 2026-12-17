"use client";

import { LogOut } from "lucide-react";
import { useTransition } from "react";
import { logout } from "@/app/(auth)/login/actions";
import { useAppStore } from "@/lib/client/store";
import { clearOfflineData } from "@/lib/client/offline-db";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

/** Signs out and forgets this device's offline copy (pages, outbox, snapshot). */
export function SignOutButton({ className, iconSize = 14 }: { className?: string; iconSize?: number }) {
  const { sync } = useAppStore();
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const onClick = () => {
    if (sync.pending && !confirm(t.shell.signOutConfirm(sync.pending))) return;
    start(async () => {
      await clearOfflineData();
      await logout();
    });
  };
  return (
    <button type="button" onClick={onClick} disabled={pending} className={cn("inline-flex items-center gap-1", className)}>
      <LogOut size={iconSize} /> {t.shell.signOut}
    </button>
  );
}
