// When the iPhone app's reminders go off. Same rhythm as the web ones (supabase/migrations/20261213000000_daily_reminders.sql):
// daily for 3 days, then once a week, and nothing after 8 until the player is back.
const DAYS = [0, 1, 2, 9, 16, 23, 30, 37];

/** The next 8 reminder times at `hour` o'clock on the phone's clock, starting today unless today is done or that hour has passed. */
export function planReminders(now: Date, hour: number, doneToday: boolean): Date[] {
  const at = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);
  const first = doneToday || at(0) <= now ? 1 : 0;
  return DAYS.map((d) => at(first + d));
}
