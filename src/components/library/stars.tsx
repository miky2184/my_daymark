"use client";

import { Star } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function Stars({ value, onChange, size = 16 }: { value: number | null | undefined; onChange?: (v: number | null) => void; size?: number }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-0.5" role={onChange ? "radiogroup" : undefined} aria-label={t.library.ratingLabel(value ?? 0)}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = (value ?? 0) >= n;
        const icon = <Star size={size} className={cn(on ? "fill-amber text-amber" : "text-line-strong")} strokeWidth={1.8} />;
        return onChange ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={t.library.stars(n)} onClick={() => onChange(value === n ? null : n)} className="p-0.5">
            {icon}
          </button>
        ) : (
          <span key={n}>{icon}</span>
        );
      })}
    </div>
  );
}
