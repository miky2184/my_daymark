import { CalendarCheck2, CalendarRange, ChartLine, Goal, LayoutDashboard, LibraryBig, ListChecks, Settings, UserRound, type LucideIcon } from "lucide-react";
import type { Messages } from "@/lib/i18n/messages";

export interface NavItem {
  href: string;
  /** Key into `t.shell.nav`. */
  label: keyof Messages["shell"]["nav"];
  Icon: LucideIcon;
}

export const DESKTOP_NAV: NavItem[] = [
  { href: "/today", label: "today", Icon: CalendarCheck2 },
  { href: "/dashboard", label: "dashboard", Icon: LayoutDashboard },
  { href: "/habits", label: "habits", Icon: ListChecks },
  { href: "/goals", label: "goals", Icon: Goal },
  { href: "/analytics", label: "analytics", Icon: ChartLine },
  { href: "/summary", label: "summary", Icon: CalendarRange },
  { href: "/library", label: "myLibrary", Icon: LibraryBig },
  { href: "/settings", label: "settings", Icon: Settings },
];

export const MOBILE_NAV: NavItem[] = [
  { href: "/today", label: "today", Icon: CalendarCheck2 },
  { href: "/dashboard", label: "dashboard", Icon: LayoutDashboard },
  { href: "/habits", label: "habits", Icon: ListChecks },
  { href: "/library", label: "library", Icon: LibraryBig },
  { href: "/settings", label: "profile", Icon: UserRound },
];
