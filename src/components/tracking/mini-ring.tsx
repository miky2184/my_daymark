import { clamp } from "@/lib/utils";

export function MiniRing({ ratio, color, size = 30, stroke = 3.5, track = "var(--track)" }: { ratio: number; color: string; size?: number; stroke?: number; track?: string }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={C} strokeDashoffset={C * (1 - clamp(ratio))} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dashoffset 700ms var(--ease-out-soft)" }}
      />
    </svg>
  );
}
