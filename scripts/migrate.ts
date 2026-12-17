/**
 * Apply versioned SQL migrations from ./drizzle. Safe to run repeatedly
 * (already-applied migrations are skipped). Used by `npm run db:migrate`
 * and by the Docker entrypoint before the app starts.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(sql), { migrationsFolder: process.env.MIGRATIONS_DIR ?? "./drizzle" });
    console.log("✓ migrations applied");
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  const cause = e instanceof Error && e.cause instanceof Error ? ` (${e.cause.message})` : "";
  console.error("✗ migration failed:", e instanceof Error ? e.message + cause : e);
  process.exit(1);
});
