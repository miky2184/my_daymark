import { PwaProvider } from "@/components/pwa/pwa-provider";
import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import { themeInitScript } from "@/components/shell/theme";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "My Daymark", template: "%s · My Daymark" },
  description: "Make every day count. Habits, progress, consistency.",
  applicationName: "My Daymark",
  icons: {
    icon: [{ url: "/brand/v2/icon-32.png", sizes: "32x32" }, { url: "/brand/v2/icon-192.png", sizes: "192x192" }],
    apple: "/brand/v2/icon-180.png",
  },
  appleWebApp: { capable: true, title: "Daymark", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1122" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${outfit.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full font-sans">
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}
