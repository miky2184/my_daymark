import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth/current-user";
import { listSessions } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { listApiTokens } from "@/lib/services/api-tokens";
import { getReminderSettings, vapidPublicKey } from "@/lib/services/notifications";
import { SettingsHeader } from "./settings-header";
import { SettingsView } from "./settings-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <SettingsHeader />
      <Suspense fallback={<Skeleton className="h-96 rounded-[22px]" />}>
        <SettingsData />
      </Suspense>
    </div>
  );
}

async function SettingsData() {
  const user = await requireUser();
  const [sessions, reminders, tokens] = await Promise.all([listSessions(user.id), getReminderSettings(db, user.id), listApiTokens(db, user.id)]);
  return (
    <SettingsView
      user={{ email: user.email, displayName: user.displayName, timezone: user.timezone }}
      currentSessionId={user.sessionId}
      sessions={sessions.map((s) => ({ id: s.id, userAgent: s.userAgent, lastSeenAt: s.lastSeenAt.toISOString() }))}
      timezones={Intl.supportedValuesOf("timeZone")}
      reminders={{ publicKey: vapidPublicKey(), ...reminders }}
      tokens={tokens.map((k) => ({ id: k.id, name: k.name, createdAt: k.createdAt.toISOString(), lastUsedAt: k.lastUsedAt?.toISOString() ?? null }))}
    />
  );
}
