import { hash, verify } from "@node-rs/argon2";

/** argon2id with OWASP-recommended minimums (19 MiB, t=2, p=1). */
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export function hashPassword(password: string) {
  return hash(password, OPTIONS);
}

export async function verifyPassword(stored: string, password: string) {
  try {
    return await verify(stored, password);
  } catch {
    return false;
  }
}

/** Used when the account doesn't exist, so timing doesn't reveal valid emails. */
export const DUMMY_HASH = "$argon2id$v=19$m=19456,t=2,p=1$ySf/xOGvAKpwfWDey/naLg$JQI/ujKKnpzOhToGgKzTToblnd4NX7KkOfFjwcB9dEE";
