"use client";

import { Laptop, Smartphone } from "lucide-react";
import { useActionState, useTransition } from "react";
import { InstallCard } from "@/components/pwa/install-card";
import { SignOutButton } from "@/components/pwa/sign-out-button";
import { LanguageSwitch } from "@/components/shell/language-switch";
import { ThemeSwitch } from "@/components/shell/theme";
import { Card, CardHeader } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import type { Messages } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";
import { changePassword, endSession, saveProfile, type FormResult } from "./actions";
import { RemindersCard, type RemindersProps } from "./reminders-card";
import { ShortcutsCard, type ShortcutToken } from "./shortcuts-card";

const input = "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15";
const label = "mb-1.5 block text-xs font-semibold text-muted";
const primary = "h-10 rounded-full bg-royal px-5 text-sm font-semibold text-white transition hover:bg-[#1f57d6] disabled:opacity-60";

interface Props {
  user: { email: string; displayName: string; timezone: string };
  currentSessionId: string;
  sessions: { id: string; userAgent: string | null; lastSeenAt: string }[];
  timezones: string[];
  reminders: RemindersProps;
  tokens: ShortcutToken[];
}

export function SettingsView({ user, currentSessionId, sessions, timezones, reminders, tokens }: Props) {
  const [profile, saveProfileAction, savingProfile] = useActionState<FormResult, FormData>(saveProfile, {});
  const [pwd, changePasswordAction, savingPwd] = useActionState<FormResult, FormData>(changePassword, {});
  const [ending, start] = useTransition();
  const { t, f } = useI18n();
  const s = t.settings;

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Card className="p-5 sm:p-6">
        <CardHeader title={s.profile.title} subtitle={user.email} />
        <form action={saveProfileAction} className="mt-5 space-y-4">
          <label className="block">
            <span className={label}>{s.profile.displayName}</span>
            <input name="displayName" defaultValue={user.displayName} maxLength={40} className={input} />
          </label>
          <label className="block">
            <span className={label}>{s.profile.timezone}</span>
            <select name="timezone" defaultValue={user.timezone} className={input}>
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replace(/_/g, " ")}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-[11px] text-subtle">{s.profile.timezoneHint}</span>
          </label>
          <Status r={profile} okText={t.common.saved} />
          <button disabled={savingProfile} className={primary}>
            {s.profile.save}
          </button>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <CardHeader title={s.appearance.title} subtitle={s.appearance.subtitle} />
        <div className="mt-5 flex items-center justify-between rounded-2xl bg-surface-2/70 p-4">
          <span className="text-sm font-medium">{s.appearance.theme}</span>
          <ThemeSwitch />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-2/70 p-4">
          <div className="min-w-0">
            <p id="settings-language" className="text-sm font-medium">
              {t.common.language}
            </p>
            <p className="mt-0.5 text-xs text-muted">{s.appearance.languageHint}</p>
          </div>
          <LanguageSwitch labelledBy="settings-language" />
        </div>
        <div className="mt-3">
          <InstallCard />
        </div>

        <div className="mt-8">
          <CardHeader title={s.password.title} />
          <form action={changePasswordAction} className="mt-4 grid gap-3 sm:grid-cols-3">
            <input name="current" type="password" autoComplete="current-password" placeholder={s.password.currentPlaceholder} className={input} aria-label={s.password.currentLabel} />
            <input name="next" type="password" autoComplete="new-password" placeholder={s.password.nextPlaceholder} className={input} aria-label={s.password.nextLabel} />
            <input name="confirm" type="password" autoComplete="new-password" placeholder={s.password.confirmPlaceholder} className={input} aria-label={s.password.confirmLabel} />
            <div className="flex items-center gap-3 sm:col-span-3">
              <button disabled={savingPwd} className={primary}>
                {s.password.submit}
              </button>
              <Status r={pwd} okText={s.password.changed} />
            </div>
          </form>
        </div>
      </Card>

      <RemindersCard {...reminders} />

      <ShortcutsCard tokens={tokens} />

      <Card className="p-5 sm:p-6 xl:col-span-2">
        <CardHeader
          title={s.devices.title}
          subtitle={s.devices.subtitle}
          action={
            <SignOutButton className="h-9 gap-1.5 rounded-full bg-surface-2 px-3.5 text-sm font-medium hover:bg-rose/10 hover:text-rose" />
          }
        />
        <ul className="mt-4 divide-y divide-line">
          {sessions.map((session) => {
            const mobile = /iphone|android|mobile/i.test(session.userAgent ?? "");
            const Icon = mobile ? Smartphone : Laptop;
            const current = session.id === currentSessionId;
            return (
              <li key={session.id} className="flex items-center gap-3 py-3">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2 text-muted">
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {describeAgent(session.userAgent, s.devices)} {current && <span className="ml-1 rounded-full bg-lime/15 px-2 py-0.5 text-[10px] font-semibold text-[#4f7f08] dark:text-lime">{s.devices.thisDevice}</span>}
                  </p>
                  <p className="text-xs text-muted">{s.devices.lastActive(f.dateTime(session.lastSeenAt))}</p>
                </div>
                {!current && (
                  <button disabled={ending} onClick={() => start(() => endSession(session.id))} className="text-xs font-medium text-muted hover:text-rose">
                    {s.devices.signOut}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

function describeAgent(ua: string | null, m: Messages["settings"]["devices"]) {
  if (!ua) return m.unknown;
  const browser = /edg\//i.test(ua) ? "Edge" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : m.browser;
  const os = /iphone|ipad/i.test(ua) ? "iOS" : /android/i.test(ua) ? "Android" : /mac os/i.test(ua) ? "macOS" : /windows/i.test(ua) ? "Windows" : /linux/i.test(ua) ? "Linux" : "";
  return os ? m.agent(browser, os) : browser;
}

function Status({ r, okText }: { r: FormResult; okText: string }) {
  if (!r.ok && !r.error) return null;
  return <p className={cn("text-sm", r.error ? "text-rose" : "text-[#4f7f08] dark:text-lime")}>{r.error ?? okText}</p>;
}
