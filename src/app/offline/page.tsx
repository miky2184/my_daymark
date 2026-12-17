import type { Metadata } from "next";
import { OfflineContent } from "./offline-content";

// Static on purpose (precached by the service worker): the text is localised on the client from the locale cookie.
export const metadata: Metadata = { title: "Offline" };

/** Served by the service worker when a page was never opened online on this device. */
export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <OfflineContent />
    </main>
  );
}
