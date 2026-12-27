import "server-only";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db/client";
import { getGoal } from "@/lib/services/goals";
import { NotFoundError } from "@/lib/services/habits";

/** The signed-in user's goal, or null when the id is malformed or not theirs. */
export async function loadGoal(id: string) {
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return getGoal(db, user.id, id).catch((e) => {
    if (e instanceof NotFoundError) return null;
    throw e;
  });
}
