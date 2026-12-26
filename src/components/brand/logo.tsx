import Image from "next/image";
import { cn } from "@/lib/utils";

/** Official My Daymark mark (from the supplied brand asset). */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/v2/mark.png"
      alt="My Daymark"
      width={size}
      height={size}
      priority
      className={cn("select-none", className)}
    />
  );
}

/** Wordmark set in Outfit to match the lockup: "My" in royal, "Daymark" in ink. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-display font-bold tracking-tight leading-none", className)}>
      <span className="text-royal">My</span>
      <span className="text-text">Daymark</span>
    </span>
  );
}

/** `payoff` is the (translated) tagline shown under the wordmark, when given. */
export function Logo({ size = 34, className, payoff }: { size?: number; className?: string; payoff?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span className="flex flex-col">
        <Wordmark className="text-[1.3rem]" />
        {payoff && <span className="mt-1 text-[11px] font-medium text-muted">{payoff}</span>}
      </span>
    </span>
  );
}
