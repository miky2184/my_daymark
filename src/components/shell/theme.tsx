"use client";

import { Monitor, MoonStar, SunMedium } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export type ThemePref = "system" | "light" | "dark";
const KEY = "daymark-theme";

/** Inline, render-blocking script: applies the theme before first paint (no flash). */
export const themeInitScript = `(function(){try{var p=localStorage.getItem('${KEY}')||'system';var d=p==='dark'||(p==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

function apply(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function ThemeSwitch({ className }: { className?: string }) {
  const [pref, setPref] = useState<ThemePref>("system");
  const { t } = useI18n();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read persisted preference after mount
    setPref((localStorage.getItem(KEY) as ThemePref) || "system");
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply((localStorage.getItem(KEY) as ThemePref) || "system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const choose = (p: ThemePref) => {
    setPref(p);
    localStorage.setItem(KEY, p);
    apply(p);
  };

  const opts = [
    { v: "light" as const, Icon: SunMedium, label: t.shell.theme.light },
    { v: "system" as const, Icon: Monitor, label: t.shell.theme.system },
    { v: "dark" as const, Icon: MoonStar, label: t.shell.theme.dark },
  ];
  return (
    <div className={cn("inline-flex rounded-full bg-surface-2 p-0.5", className)} role="radiogroup" aria-label={t.shell.theme.label}>
      {opts.map(({ v, Icon, label }) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={pref === v}
          aria-label={label}
          title={label}
          onClick={() => choose(v)}
          className={cn(
            "grid h-7 w-8 place-items-center rounded-full transition-all",
            pref === v ? "bg-surface text-text shadow-sm" : "text-subtle hover:text-text",
          )}
        >
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}
