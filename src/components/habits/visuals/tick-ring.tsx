import { clamp, r2 } from "@/lib/utils";
import { gradientAt } from "./color";

/** A dial of radial ticks that light up along a brand gradient. */
export function TickRing({
  ratio,
  stops,
  ticks = 44,
  size = 150,
  children,
  className,
}: {
  ratio: number;
  stops: string[];
  ticks?: number;
  size?: number;
  children?: React.ReactNode;
  className?: string;
}) {
  const lit = Math.round(clamp(ratio) * ticks);
  const c = size / 2;
  const rOut = c - 6;
  const rIn = c - 18;
  return (
    <div className={className} style={{ position: "relative", width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>
        {Array.from({ length: ticks }, (_, i) => {
          const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
          const on = i < lit;
          return (
            <line
              key={i}
              x1={r2(c + Math.cos(a) * rIn)}
              y1={r2(c + Math.sin(a) * rIn)}
              x2={r2(c + Math.cos(a) * rOut)}
              y2={r2(c + Math.sin(a) * rOut)}
              stroke={on ? gradientAt(stops, i / ticks) : "var(--track)"}
              strokeWidth={on ? 4.2 : 3.2}
              strokeLinecap="round"
              style={{ transition: `stroke 300ms ease ${i * 12}ms` }}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
