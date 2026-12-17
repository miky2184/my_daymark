/**
 * Server start-up hook: runs the reminder loop (Web Push) in the Node.js server.
 * One app process serves My Daymark, so an in-process timer is enough (no cron, no queue);
 * notification_log keeps every reminder at most once a day even across restarts.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const g = globalThis as { __daymarkReminders?: boolean };
  if (g.__daymarkReminders) return; // dev reloads re-run register()

  const { pushEnabled, runReminders } = await import("@/lib/services/notifications");
  if (!pushEnabled()) return;
  const { db } = await import("@/lib/db/client");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runReminders(db);
    } catch (e) {
      console.error("[reminders] tick failed", e);
    } finally {
      running = false;
    }
  };
  g.__daymarkReminders = true;
  // Start just after the next whole minute, then every minute.
  setTimeout(() => {
    void tick();
    setInterval(() => void tick(), 60_000);
  }, 60_000 - (Date.now() % 60_000) + 2_000);
  console.log("[reminders] push reminders on");
}
