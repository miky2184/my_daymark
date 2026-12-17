import { LogoMark, Wordmark } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/skeleton";

/** Static shell shown instantly while the session and data stream in. */
export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy>
      <aside className="hidden w-64 shrink-0 flex-col gap-3 border-r border-line px-4 py-6 lg:flex">
        <div className="flex items-center gap-2.5 px-2">
          <LogoMark size={34} />
          <Wordmark className="text-[1.3rem]" />
        </div>
        <div className="mt-10 space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10 rounded-xl" />
          ))}
        </div>
      </aside>
      <div className="mx-auto w-full max-w-[1320px] flex-1 space-y-5 px-4 pt-5 sm:px-6 lg:px-10 lg:pt-9">
        <Skeleton className="h-40 rounded-[22px]" />
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-64 rounded-[22px]" />
          ))}
        </div>
      </div>
    </div>
  );
}
