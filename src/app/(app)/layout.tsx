import { Celebration } from "@/components/achievements/celebration";
import { OfflineBanner } from "@/components/pwa/offline-banner";
import { OfflineWarmup } from "@/components/pwa/offline-warmup";
import { io } from "next/cache";
import { Suspense } from "react";
import { BottomNav } from "@/components/shell/bottom-nav";
import { MobileTopBar } from "@/components/shell/mobile-top-bar";
import { ShellTitle } from "@/components/shell/shell-title";
import { ShellSkeleton } from "@/components/shell/shell-skeleton";
import { Sidebar } from "@/components/shell/sidebar";
import { Toaster } from "@/components/shell/toaster";
import { requireUser } from "@/lib/auth/current-user";
import { AppStoreProvider } from "@/lib/client/store";
import { I18nProvider } from "@/lib/i18n/client";
import { db } from "@/lib/db/client";
import { todayIn } from "@/lib/domain/dates";
import { loadAppData } from "@/lib/services/app-data";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}

/** Reads the session (request-time), so it streams behind the Suspense boundary. */
async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await io();
  const data = await loadAppData(db, user, todayIn(user.timezone));
  return (
    <I18nProvider locale={user.locale}>
      <AppStoreProvider initial={data}>
        <div className="flex min-h-dvh">
          <div className="contents print:hidden"><Sidebar /></div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="contents print:hidden"><MobileTopBar /></div>
            <main className="w-full max-w-[1440px] flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+96px)] pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-9">
              <div className="contents print:hidden"><OfflineBanner /></div>
              <OfflineWarmup />
              {children}
            </main>
          </div>
        </div>
        <div className="contents print:hidden"><BottomNav /></div>
        <div className="contents print:hidden"><Toaster /></div>
        <Celebration />
        <ShellTitle />
      </AppStoreProvider>
    </I18nProvider>
  );
}
