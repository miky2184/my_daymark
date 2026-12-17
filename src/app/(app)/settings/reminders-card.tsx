"use client";

import { BellOff, BellRing, Send } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { saveReminderSettings, type FormResult } from "./actions";

export interface RemindersProps {
  /** VAPID public key; null when the server has no push configured. */
  publicKey: string | null;
  evening: string | null;
  summaryPush: boolean;
}

type DeviceState = "checking" | "unsupported" | "ios-install" | "denied" | "off" | "on";

const input = "h-11 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm outline-none transition focus:border-royal focus:ring-4 focus:ring-royal/15";
const pill = "inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition disabled:opacity-60";

function keyBytes(base64url: string) {
  const b64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function registration() {
  if (!("serviceWorker" in navigator)) return null;
  // The PWA provider registers the worker; give it a moment on first load.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
}

async function post(body: unknown) {
  const res = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: (await res.json().catch(() => ({}))) as { ok?: boolean } };
}

export function RemindersCard({ publicKey, evening, summaryPush }: RemindersProps) {
  const { t } = useI18n();
  const r = t.reminders;
  const [device, setDevice] = useState<DeviceState>("checking");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [eveningValue, setEvening] = useState(evening ?? "");
  const [summary, setSummary] = useState(summaryPush);
  const [saved, setSaved] = useState<FormResult>({});
  const [saving, start] = useTransition();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      const ios = /iphone|ipad/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      let next: DeviceState;
      if (!supported) next = ios && !standalone ? "ios-install" : "unsupported";
      else if (Notification.permission === "denied") next = "denied";
      else {
        const reg = await registration();
        const sub = await reg?.pushManager.getSubscription();
        next = reg ? (sub ? "on" : "off") : "unsupported";
      }
      if (!cancelled) setDevice(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = async () => {
    if (!publicKey) return;
    setBusy(true);
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setDevice(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await registration();
      if (!reg) return setDevice("unsupported");
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
      const res = await post({ action: "subscribe", subscription: sub.toJSON() });
      setDevice(res.ok ? "on" : "off");
      if (!res.ok) setNote({ text: r.testFailed, error: true });
    } catch {
      setNote({ text: r.testFailed, error: true });
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setNote(null);
    try {
      const sub = await (await registration())?.pushManager.getSubscription();
      if (sub) {
        await post({ action: "unsubscribe", endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setDevice("off");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    const res = await post({ action: "test" }).catch(() => ({ ok: false, data: {} as { ok?: boolean } }));
    setNote(res.ok && res.data.ok ? { text: r.testSent } : { text: r.testFailed, error: true });
    setBusy(false);
  };

  const status =
    !publicKey ? r.unavailable
    : device === "unsupported" ? r.unsupported
    : device === "ios-install" ? r.iosHint
    : device === "denied" ? r.denied
    : null;

  return (
    <Card className="p-5 sm:p-6 xl:col-span-2">
      <CardHeader title={r.title} subtitle={r.subtitle} />
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl bg-surface-2/70 p-4">
          {status ? (
            <p className="text-sm text-muted">{status}</p>
          ) : (
            <>
              <p className="flex items-center gap-2 text-sm font-medium">
                {device === "on" ? <BellRing size={16} className="text-royal" /> : <BellOff size={16} className="text-muted" />}
                {device === "on" ? r.deviceOn : r.deviceOff}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {device === "on" ? (
                  <>
                    <button type="button" onClick={test} disabled={busy} className={cn(pill, "bg-royal text-white hover:bg-[#1f57d6]")}>
                      <Send size={15} /> {r.test}
                    </button>
                    <button type="button" onClick={disable} disabled={busy} className={cn(pill, "bg-surface text-text hover:bg-surface-3")}>
                      {r.disable}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={enable} disabled={busy || device === "checking"} className={cn(pill, "bg-royal text-white hover:bg-[#1f57d6]")}>
                    <BellRing size={15} /> {r.enable}
                  </button>
                )}
              </div>
              {note && <p className={cn("mt-2 text-sm", note.error ? "text-rose" : "text-[#4f7f08] dark:text-lime")}>{note.text}</p>}
            </>
          )}
          <p className="mt-3 text-xs text-muted">{r.perHabit}</p>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => setSaved(await saveReminderSettings({ evening: eveningValue, summaryPush: summary })));
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-muted">{r.evening}</span>
            <input type="time" value={eveningValue} onChange={(e) => setEvening(e.target.value)} className={input} />
            <span className="mt-1 block text-[11px] text-subtle">{r.eveningHint}</span>
          </label>
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={summary} onChange={(e) => setSummary(e.target.checked)} className="mt-1 size-4 accent-royal" />
            <span>
              <span className="block text-sm font-medium">{r.summaryPush}</span>
              <span className="block text-[11px] text-subtle">{r.summaryPushHint}</span>
            </span>
          </label>
          <div className="flex items-center gap-3">
            <button disabled={saving} className={cn(pill, "bg-royal text-white hover:bg-[#1f57d6]")}>
              {r.save}
            </button>
            {(saved.ok || saved.error) && <p className={cn("text-sm", saved.error ? "text-rose" : "text-[#4f7f08] dark:text-lime")}>{saved.error ?? t.common.saved}</p>}
          </div>
        </form>
      </div>
    </Card>
  );
}
