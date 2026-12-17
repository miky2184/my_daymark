import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function clamp(n: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, n));
}

export function pct(ratio: number) {
  return `${Math.round(clamp(ratio) * 100)}%`;
}

/** Round SVG coordinates so server (Node) and browser render identical markup. */
export function r2(n: number) {
  return Math.round(n * 100) / 100;
}
