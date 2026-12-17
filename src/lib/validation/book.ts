import { z } from "zod";
import type { Messages } from "@/lib/i18n/messages";

/** Covers are only ever fetched from Open Library, through the Next.js image optimizer. */
export const COVER_URL = /^https:\/\/covers\.openlibrary\.org\/b\/(id|isbn|olid)\/[A-Za-z0-9-]+-(S|M|L)\.jpg$/;

export const bookStatus = z.enum(["to_read", "reading", "completed", "abandoned"]);

export const bookInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  authors: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  isbn13: z
    .string()
    .trim()
    .regex(/^\d{13}$/)
    .nullable()
    .optional(),
  coverUrl: z.string().regex(COVER_URL).nullable().optional(),
  totalPages: z.coerce.number().int().positive().max(20_000).nullable().optional(),
  status: bookStatus.default("to_read"),
  source: z.enum(["manual", "openlibrary"]).default("manual"),
  externalId: z.string().max(80).nullable().optional(),
});
export type BookInput = z.infer<typeof bookInputSchema>;

export const bookUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  authors: z.array(z.string().trim().min(1).max(120)).max(10).optional(),
  totalPages: z.coerce.number().int().positive().max(20_000).nullable().optional(),
  status: bookStatus.optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  review: z.string().trim().max(4000).nullable().optional(),
  notes: z.string().trim().max(8000).nullable().optional(),
});
export type BookUpdate = z.infer<typeof bookUpdateSchema>;

/** The first issue of a failed book parse, as a message in the user's language. */
export function bookIssueMessage(issues: z.ZodError["issues"], errors: Messages["library"]["errors"], fallback: string): string {
  const issue = issues[0];
  if (!issue) return fallback;
  switch (issue.path[0]) {
    case "title":
      return issue.code === "too_small" ? errors.titleRequired : errors.titleTooLong;
    case "authors":
      return errors.authors;
    case "isbn13":
      return errors.isbn;
    case "totalPages":
      return errors.pages;
    case "rating":
      return errors.rating;
    case "review":
      return errors.reviewTooLong;
    case "notes":
      return errors.notesTooLong;
    default:
      return fallback;
  }
}
