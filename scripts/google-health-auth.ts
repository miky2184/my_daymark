/**
 * One-off: get the Google Health refresh token for the Fitbit sync (GOOGLE_HEALTH_REFRESH_TOKEN).
 * Run it on a machine with a browser (your Mac, not the NUC):
 *   npm run google-health:auth
 * It needs the "Desktop app" OAuth client of your Google Cloud project: GOOGLE_HEALTH_CLIENT_ID
 * and GOOGLE_HEALTH_CLIENT_SECRET from the environment, or typed at the prompt (the secret hidden).
 * Google redirects back to a temporary server on 127.0.0.1 (loopback flow with PKCE); the token
 * is printed once, to be copied into the NUC's .env. Revoke it at https://myaccount.google.com/permissions.
 */
import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { createInterface } from "node:readline";

const SCOPES = [
  "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
  "https://www.googleapis.com/auth/googlehealth.sleep.readonly",
  // Optional (the consent page lets you untick it): when the tracker last synced.
  "https://www.googleapis.com/auth/googlehealth.settings.readonly",
];

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
      out._writeToOutput = (s: string) => out.output.write(s.startsWith(question) ? s : "");
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

async function main() {
  const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID || (await ask("Client ID: "));
  const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET || (await ask("Client secret: ", true));
  if (!clientId || !clientSecret) throw new Error("Client ID and secret are required.");

  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(16).toString("base64url");

  const code = await new Promise<{ code: string; redirectUri: string }>((resolve, reject) => {
    let redirectUri = "";
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? "/", redirectUri);
      if (url.pathname !== "/") {
        res.writeHead(404).end();
        return;
      }
      const error = url.searchParams.get("error");
      const ok = !error && url.searchParams.get("state") === state && url.searchParams.get("code");
      res.writeHead(ok ? 200 : 400, { "content-type": "text/plain; charset=utf-8" });
      res.end(ok ? "Autorizzazione ricevuta: puoi chiudere questa scheda e tornare al terminale." : `Autorizzazione non riuscita: ${error ?? "risposta non valida"}`);
      server.close();
      if (ok) resolve({ code: url.searchParams.get("code")!, redirectUri });
      else reject(new Error(`Authorization failed: ${error ?? "state mismatch"}`));
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      redirectUri = `http://127.0.0.1:${port}`;
      const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      auth.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: SCOPES.join(" "),
        access_type: "offline",
        prompt: "consent",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
      }).toString();
      console.log(`\nOpening the browser. If it does not open, visit:\n\n${auth}\n`);
      if (process.platform === "darwin") execFile("open", [auth.toString()]);
    });
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code: code.code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: code.redirectUri }),
  });
  const token = (await res.json()) as { access_token?: string; refresh_token?: string; scope?: string; error?: string; error_description?: string };
  if (!res.ok || !token.access_token) throw new Error(`Token exchange failed: ${token.error ?? res.status} ${token.error_description ?? ""}`);
  if (!token.refresh_token) {
    throw new Error("Google returned no refresh token: remove the app's access at https://myaccount.google.com/permissions and run this again.");
  }

  const granted = new Set((token.scope ?? "").split(" "));
  const missing = SCOPES.slice(0, 2).filter((s) => !granted.has(s));
  if (missing.length) console.warn(`\nWarning: not granted, the sync will miss data: ${missing.map((s) => s.split("/").at(-1)).join(", ")}`);

  // The account must have a Google Health profile (set up in the Google Health app).
  const identity = await fetch("https://health.googleapis.com/v4/users/me/identity", { headers: { authorization: `Bearer ${token.access_token}` } });
  if (!identity.ok) {
    const body = (await identity.json().catch(() => null)) as { error?: { message?: string; details?: { reason?: string }[] } } | null;
    const reason = body?.error?.details?.find((d) => d.reason)?.reason ?? body?.error?.message ?? identity.status;
    console.warn(`\nWarning: the Google Health API answered ${reason}.${reason === "ACCOUNT_NOT_LINKED" ? " Open the Google Health app and finish its setup, then run this again." : ""}`);
  } else {
    console.log("\nGoogle Health API: account linked.");
  }

  console.log("\nAdd this line to the .env on the NUC (do not share it: it reads your health data):\n");
  console.log(`GOOGLE_HEALTH_REFRESH_TOKEN=${token.refresh_token}\n`);
}

main().catch((e) => {
  console.error(`\n${(e as Error).message}`);
  process.exit(1);
});
