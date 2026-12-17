"use client";

import { useEffect, useState } from "react";
import { DAYMARK_STOPS, gradientAt } from "@/components/habits/visuals/color";
import { clamp, r2 } from "@/lib/utils";

/** Count up/down smoothly to `target` (ease-out). */
export function useAnimatedNumber(target: number, duration = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const from = v;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setV(from + (target - from) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from the current value on target change only
  }, [target, duration]);
  return v;
}

/**
 * The day, drawn as the brand's ribbon: an arc coloured along the Daymark
 * gradient (royal → violet → rose → ember → amber), built from small
 * segments so the colour follows the curve.
 */
export function ProgressRing({
  ratio,
  size = 220,
  stroke = 18,
  children,
}: {
  ratio: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
}) {
  const shown = useAnimatedNumber(clamp(ratio));
  const c = size / 2;
  const r = c - stroke / 2 - 2;
  const SEG = 120;
  const lit = shown * SEG;
  const pt = (i: number) => {
    const a = (i / SEG) * Math.PI * 2 - Math.PI / 2;
    return [r2(c + Math.cos(a) * r), r2(c + Math.sin(a) * r)];
  };
  const segments = [];
  for (let i = 0; i < Math.floor(lit); i++) {
    const [x1, y1] = pt(i);
    const [x2, y2] = pt(Math.min(i + 1.15, lit));
    segments.push(<line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={gradientAt(DAYMARK_STOPS, i / SEG)} strokeWidth={stroke} />);
  }
  if (lit % 1 > 0.01) {
    const i = Math.floor(lit);
    const [x1, y1] = pt(i);
    const [x2, y2] = pt(lit);
    segments.push(<line key="tail" x1={x1} y1={y1} x2={x2} y2={y2} stroke={gradientAt(DAYMARK_STOPS, i / SEG)} strokeWidth={stroke} />);
  }
  const [sx, sy] = pt(0);
  const [ex, ey] = pt(lit);
  const endColor = gradientAt(DAYMARK_STOPS, lit / SEG);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        {shown > 0.005 && (
          <>
            <circle cx={sx} cy={sy} r={stroke / 2} fill={DAYMARK_STOPS[0]} />
            {segments}
            <circle cx={ex} cy={ey} r={stroke / 2} fill={endColor} />
            <circle cx={ex} cy={ey} r={stroke / 2 + 4} fill={endColor} opacity="0.18" />
          </>
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
