import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 rounded-full px-1 text-sm font-medium text-muted hover:text-text">
      <ChevronLeft size={16} /> {label}
    </Link>
  );
}
