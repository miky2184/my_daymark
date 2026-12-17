import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "soft" | "ghost" | "outline";
type Size = "sm" | "md" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-royal text-white shadow-[0_6px_16px_-6px_rgb(36_99_235/0.6)] hover:bg-[#1f57d6]",
  soft: "bg-surface-2 text-text hover:bg-surface-3",
  ghost: "text-muted hover:bg-surface-2 hover:text-text",
  outline: "border border-line-strong text-text hover:bg-surface-2",
};
const sizes: Record<Size, string> = {
  sm: "h-8 rounded-full px-3 text-xs",
  md: "h-10 rounded-full px-4 text-sm",
  icon: "h-9 w-9 rounded-full",
};

export function Button({
  variant = "soft",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center gap-1.5 font-medium transition-all duration-200 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}
