import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { getI18n } from "@/lib/i18n/server";

/** Designed empty state for sections not built yet in the prototype (Server Component). */
export async function ComingSoon({ title, phase, Icon, points }: { title: string; phase: string; Icon: LucideIcon; points: string[] }) {
  const { t } = await getI18n();
  return (
    <div className="card relative mx-auto mt-4 max-w-xl overflow-hidden p-8 text-center sm:p-10">
      <div className="daymark-gradient pointer-events-none absolute -top-28 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full opacity-[0.14] blur-3xl" />
      <div className="relative mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-royal/10 text-royal">
        <Icon size={28} />
      </div>
      <h1 className="relative mt-5 font-display text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="relative mt-1 text-sm text-muted">{t.shell.comingSoon.arriving(phase)}</p>
      <ul className="relative mx-auto mt-6 max-w-sm space-y-2 text-left text-sm">
        {points.map((p) => (
          <li key={p} className="flex items-start gap-2.5 text-muted">
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-royal" />
            {p}
          </li>
        ))}
      </ul>
      <Link href="/today" className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm font-medium hover:bg-surface-3">
        <LogoMark size={18} /> {t.shell.comingSoon.backToToday}
      </Link>
    </div>
  );
}
