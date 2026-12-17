/**
 * Create a real (non-demo) account.
 *   npm run user:create -- --email you@example.com --name "Your Name" [--timezone Europe/Rome] [--locale en|it]
 * The password is read from a hidden prompt (or DAYMARK_PASSWORD for automation).
 */
import { createInterface } from "node:readline";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/lib/db/schema";
import { DEFAULT_LOCALE, LOCALES, isLocale } from "../src/lib/i18n/config";
import type { DB } from "../src/lib/db/types";
import { createUser, findUserByEmail } from "../src/lib/services/users";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    out._writeToOutput = (s: string) => out.output.write(s.startsWith(question) ? s : "");
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main() {
  const email = arg("email");
  const name = arg("name");
  const timezone = arg("timezone") ?? process.env.APP_TIMEZONE ?? "Europe/Rome";
  const locale = arg("locale") ?? DEFAULT_LOCALE;
  if (!email || !name) throw new Error('Usage: npm run user:create -- --email you@example.com --name "Your Name" [--locale en|it]');
  if (!isLocale(locale)) throw new Error(`Unknown locale "${locale}" (use one of: ${LOCALES.join(", ")})`);
  const password = process.env.DAYMARK_PASSWORD ?? (await askHidden("Password (min 10 chars): "));
  if (!process.env.DAYMARK_PASSWORD && (await askHidden("Repeat password: ")) !== password) throw new Error("Passwords do not match");

  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  const db = drizzle(sql, { schema }) as unknown as DB;
  try {
    if (await findUserByEmail(db, email)) throw new Error("An account with this email already exists");
    await createUser(db, { email, password, displayName: name, timezone, locale });
    console.log(`✓ account created for ${email}`);
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
