import type { Metadata } from "next";
import { AddBookHeader } from "./add-book-header";
import { AddBookView } from "./add-book-view";

/** English fallback; ShellTitle sets the title in the account language on the client. */
export const metadata: Metadata = { title: "Add a book" };

export default function AddBookPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AddBookHeader />
      <AddBookView />
    </div>
  );
}
