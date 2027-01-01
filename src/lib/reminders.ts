// Daily reminder copy and the daily bonus numbers (the database decides who gets a reminder and pays the bonus:
// supabase/migrations/20261213000000_daily_reminders.sql; these mirror it for display).

export const REMINDER_HOURS = [
  { hour: 9, label: "9 AM" },
  { hour: 12, label: "Noon" },
  { hour: 18, label: "6 PM" },
  { hour: 20, label: "8 PM" },
] as const;
export const DEFAULT_REMINDER_HOUR = 18;

/** Daily bonus for the first check-off of a day: 10, plus 5 per earlier day played, up to 30. Never resets. */
export function dailyBonus(daysPlayedBefore: number): number {
  return 10 + 5 * Math.min(Math.max(daysPlayedBefore, 0), 4);
}

/** The notification's text. `pick` (0..1) chooses the wording; a city name is only used when the player named it. */
export function reminderMessage(bonus: number, cityName: string | null, pick: number): { title: string; body: string } {
  const lines = [
    `Your city is waiting. Check off one task today for +${bonus} bonus coins.`,
    cityName
      ? `${cityName} could use a new building. One task today earns +${bonus} bonus coins.`
      : `Your city could use a new building. One task today earns +${bonus} bonus coins.`,
    `A small step counts. Check off a habit and grab today's +${bonus} daily bonus.`,
  ];
  return { title: "LifeCity", body: lines[Math.min(lines.length - 1, Math.floor(pick * lines.length))] };
}

export type ReportAlertKind = "new" | "reminder";

/** The admins' alert about player reports. Leaves the names out: a reported name may be offensive. */
export function reportAlertMessage(kind: ReportAlertKind, count: number, open: number): { title: string; body: string } {
  if (kind === "reminder") {
    return { title: "Player report still open", body: `${count === 1 ? "A report has" : `${count} reports have`} been waiting 12 hours. Tap to review.` };
  }
  return {
    title: count === 1 ? "New player report" : `${count} new player reports`,
    body: open > count ? `${open} reports are open. Tap to review.` : "Tap to review.",
  };
}
