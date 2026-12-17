"use client";

/**
 * Service worker registration, install prompt and update notice.
 * The SW is registered in production only (or with NEXT_PUBLIC_ENABLE_SW=1),
 * so `next dev` never serves stale bundles.
 */
import { RefreshCw } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n/client";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaValue {
  supported: boolean;
  standalone: boolean;
  ios: boolean;
  canInstall: boolean;
  install: () => Promise<void>;
}

const PwaContext = createContext<PwaValue>({ supported: false, standalone: false, ios: false, canInstall: false, install: async () => {} });

const ENABLED = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "1";

export function PwaProvider({ children }: { children: ReactNode }) {
  const [env, setEnv] = useState({ supported: false, standalone: false, ios: false });
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const reloading = useRef(false);

  useEffect(() => {
    const supported = "serviceWorker" in navigator;
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only facts, read once after mount
    setEnv({ supported, standalone, ios });

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if (supported && ENABLED) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
          reg.addEventListener("updatefound", () => {
            const sw = reg.installing;
            sw?.addEventListener("statechange", () => {
              if (sw.state === "installed" && navigator.serviceWorker.controller) setWaiting(sw);
            });
          });
        })
        .catch(() => {});
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (reloading.current) location.reload();
      });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  }, [prompt]);

  const applyUpdate = () => {
    reloading.current = true;
    waiting?.postMessage({ type: "SKIP_WAITING" });
  };

  return (
    <PwaContext.Provider value={{ ...env, canInstall: !!prompt, install }}>
      {children}
      {waiting && <UpdateBanner onReload={applyUpdate} />}
    </PwaContext.Provider>
  );
}

/** Rendered from the root layout, outside any I18nProvider: useI18n falls back to the locale cookie. */
function UpdateBanner({ onReload }: { onReload: () => void }) {
  const { t } = useI18n();
  return (
    <div role="status" className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+88px)] z-50 flex justify-center px-4 lg:bottom-6">
      <div className="flex items-center gap-3 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-lg dark:bg-white dark:text-ink">
        {t.pwa.update.ready}
        <button onClick={onReload} className="inline-flex items-center gap-1.5 rounded-full bg-royal px-3 py-1 text-xs font-semibold text-white">
          <RefreshCw size={12} /> {t.pwa.update.reload}
        </button>
      </div>
    </div>
  );
}

export const usePwa = () => useContext(PwaContext);
