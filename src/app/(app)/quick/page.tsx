import type { Metadata } from "next";
import { Suspense } from "react";
import { QuickView } from "./quick-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Quick log" };

export default function QuickPage() {
  return (
    <Suspense>
      <QuickView />
    </Suspense>
  );
}
