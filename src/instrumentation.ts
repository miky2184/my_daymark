/**
 * Server start-up hook: one minute-by-minute loop in the Node.js server for the reminders
 * (Web Push) and the background Garmin sync. One app process serves My Daymark, so an
 * in-process timer is enough (no cron, no queue); notification_log keeps every reminder at
 * most once a day even across restarts.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const g = globalThis as { __daymarkReminders?: boolean };
  if (g.__daymarkReminders) return; // dev reloads re-run register()

  const { pushEnabled, runReminders } = await import("@/lib/services/notifications");
  const { garminAutoMinutes, runGarminAuto } = await import("@/lib/services/garmin");
  const push = pushEnabled();
  const garmin = garminAutoMinutes();
  if (!push && !garmin) return;
  const { db } = await import("@/lib/db/client");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      if (push) await runReminders(db).catch((e) => console.error("[reminders] tick failed", e));
      if (garmin) await runGarminAuto(db).catch((e) => console.error("[garmin] auto sync failed", e));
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
  if (push) console.log("[reminders] push reminders on");
  if (garmin) console.log(`[garmin] auto sync every ${garmin} min`);
}
