"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { todayIn } from "@/lib/domain/dates";
import { getI18n } from "@/lib/i18n/server";
import { NotFoundError } from "@/lib/services/habits";
import { createBook, deleteBook, logPages, updateBook } from "@/lib/services/library";
import { bookInputSchema, bookIssueMessage, bookUpdateSchema } from "@/lib/validation/book";

export interface BookActionState {
  error?: string;
}

const id = z.string().uuid();

function refresh() {
  revalidatePath("/", "layout");
}

export async function addBook(input: unknown): Promise<BookActionState> {
  const user = await requireUser();
  const parsed = bookInputSchema.safeParse(input);
  if (!parsed.success) {
    const { t } = await getI18n();
    return { error: bookIssueMessage(parsed.error.issues, t.library.errors, t.library.errors.checkDetails) };
  }
  const bookId = await createBook(db, user.id, parsed.data, todayIn(user.timezone));
  refresh();
  redirect(`/library/${bookId}`);
}

export async function saveBook(bookId: string, patch: unknown): Promise<BookActionState> {
  const user = await requireUser();
  const { t } = await getI18n();
  const parsed = bookUpdateSchema.safeParse(patch);
  if (!parsed.success) return { error: bookIssueMessage(parsed.error.issues, t.library.errors, t.library.errors.invalidValue) };
  try {
    await updateBook(db, user.id, id.parse(bookId), parsed.data, todayIn(user.timezone));
  } catch (e) {
    if (e instanceof NotFoundError) return { error: t.library.errors.notFound };
    throw e;
  }
  refresh();
  return {};
}

export async function setPage(bookId: string, page: number): Promise<BookActionState> {
  const user = await requireUser();
  const { t } = await getI18n();
  const p = z.number().int().min(0).max(20_000).safeParse(page);
  if (!p.success) return { error: t.library.errors.enterPage };
  const today = todayIn(user.timezone);
  try {
    await logPages(db, user, id.parse(bookId), p.data, today, today);
  } catch (e) {
    if (e instanceof NotFoundError) return { error: t.library.errors.notFound };
    if (e instanceof Error && e.message.startsWith("pages_rejected")) return { error: t.library.errors.habitInactive };
    throw e;
  }
  refresh();
  return {};
}

export async function removeBook(bookId: string) {
  const user = await requireUser();
  await deleteBook(db, user.id, id.parse(bookId));
  refresh();
  redirect("/library");
}
