import type { MetadataRoute } from "next";
import { getMessages } from "@/lib/i18n/messages";
import { requestLocale } from "@/lib/i18n/server";

/** Shortcut labels follow the language cookie (or Accept-Language) of whoever installs the app. */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = getMessages(await requestLocale());
  const icon = [{ src: "/brand/v2/icon-192.png", sizes: "192x192" }];
  return {
    id: "/",
    name: "My Daymark",
    short_name: "Daymark",
    description: "Make every day count. Habits, progress, consistency.",
    start_url: "/today?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f7fb",
    theme_color: "#f5f7fb",
    categories: ["health", "lifestyle", "productivity"],
    icons: [
      { src: "/brand/v2/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/v2/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/v2/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Long-press the app icon: log in one tap without going through Today.
    shortcuts: [
      { name: t.quick.title, short_name: t.shell.nav.quick, url: "/quick?source=shortcut", icons: icon },
      { name: t.shell.nav.today, url: "/today?source=shortcut", icons: icon },
      { name: t.summary.openSummary, short_name: t.shell.nav.summary, url: "/summary?source=shortcut", icons: icon },
    ],
  };
}
