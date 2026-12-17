/** Interpolate along a list of hex stops; t in 0..1. */
export function gradientAt(stops: string[], t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = hex(stops[i]);
  const b = hex(stops[i + 1]);
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

function hex(h: string): number[] {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const DAYMARK_STOPS = ["#2463EB", "#7B4AE2", "#FF3A6C", "#FF7F2D", "#FEB702"];

function toHex(c: number[]) {
  return `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}

/** Mix two hex colours: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  return toHex(x.map((v, k) => v + (y[k] - v) * t));
}

/** Shades of one habit colour, so every drawing follows the colour the user picked. */
export function tones(base: string) {
  return {
    base,
    light: mix(base, "#ffffff", 0.38),
    soft: mix(base, "#ffffff", 0.72),
    dark: mix(base, "#000000", 0.22),
    deep: mix(base, "#000000", 0.4),
  };
}
