import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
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
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Today", url: "/today?source=pwa", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
      { name: "Dashboard", url: "/dashboard?source=pwa", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
