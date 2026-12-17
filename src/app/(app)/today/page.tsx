import type { Metadata } from "next";
import { TodayView } from "./today-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return <TodayView />;
}
