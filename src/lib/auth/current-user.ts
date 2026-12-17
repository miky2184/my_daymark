import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { userFromSessionCookie } from "./session";

/** Data Access Layer entry point: one session lookup per request. */
export const getCurrentUser = cache(userFromSessionCookie);

/** For pages and Server Actions: never trust the client, always re-check. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export class UnauthorizedError extends Error {}

/** For Route Handlers: 401 instead of a redirect. */
export async function requireApiUser() {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}
