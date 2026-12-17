"use client";

import { useEffect } from "react";

const PAGES = ["/today", "/dashboard", "/habits", "/settings"];

/**
 * Mounted in the signed-in shell: asks the service worker to keep offline copies
 * of the main pages. Runs after sign-in too, which is a client-side navigation.
 */
export function OfflineWarmup() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const t = setTimeout(() => {
      void navigator.serviceWorker.getRegistration().then((reg) => reg?.active?.postMessage({ type: "WARM", urls: [...PAGES, location.pathname] }));
    }, 1500);
    return () => clearTimeout(t);
  }, []);
  return null;
}
