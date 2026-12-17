"use client";

import Image from "next/image";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const SPINES = ["#2463EB", "#7B4AE2", "#FF3A6C", "#FF7F2D", "#06B5D2", "#413DC5", "#84CB13"];

/** Cover from Open Library (proxied by the image optimizer) or a typographic placeholder. */
export function BookCover({ title, author, coverUrl, className, sizes = "120px" }: { title: string; author?: string; coverUrl?: string | null; className?: string; sizes?: string }) {
  const { t } = useI18n();
  const hue = SPINES[[...title].reduce((a, c) => a + c.charCodeAt(0), 0) % SPINES.length];
  return (
    <div className={cn("relative aspect-[2/3] overflow-hidden rounded-lg bg-surface-2 shadow-[0_8px_20px_-10px_rgba(16,28,50,0.45)]", className)}>
      {coverUrl ? (
        <Image src={coverUrl} alt={t.library.coverAlt(title)} fill sizes={sizes} className="object-cover" />
      ) : (
        <div className="absolute inset-0 flex flex-col justify-between p-2.5 text-white" style={{ background: `linear-gradient(160deg, ${hue}, ${hue}cc 60%, #101C32)` }}>
          <span className="line-clamp-4 font-display text-[13px] font-semibold leading-tight">{title}</span>
          {author && <span className="line-clamp-2 text-[10px] opacity-80">{author}</span>}
          <span className="absolute inset-y-0 left-0 w-1.5 bg-black/15" />
        </div>
      )}
    </div>
  );
}
