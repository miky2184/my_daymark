import type { Metadata } from "next";
import { EditHabitView } from "./edit-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Edit habit" };

export default function EditHabitPage() {
  return <EditHabitView />;
}
