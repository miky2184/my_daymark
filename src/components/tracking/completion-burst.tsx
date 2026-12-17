import { BRAND_HEX } from "@/lib/domain/types";
import { r2 } from "@/lib/utils";

const RAY_COLORS = [BRAND_HEX.lime, BRAND_HEX.lagoon, BRAND_HEX.amber, BRAND_HEX.ember, BRAND_HEX.rose, BRAND_HEX.royal];

/** The logo's six rays, radiating once when a habit is completed. */
export function CompletionBurst() {
  return (
    <svg viewBox="-50 -50 100 100" className="animate-burst pointer-events-none absolute inset-0 m-auto h-40 w-40" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <line
            key={i}
            x1={r2(Math.cos(a) * 26)}
            y1={r2(Math.sin(a) * 26)}
            x2={r2(Math.cos(a) * 40)}
            y2={r2(Math.sin(a) * 40)}
            stroke={RAY_COLORS[i % RAY_COLORS.length]}
            strokeWidth="5"
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}
