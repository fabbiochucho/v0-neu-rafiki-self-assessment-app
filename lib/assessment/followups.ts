/**
 * Pure predicate for the followup-reminders cron
 * (app/api/cron/followup-reminders/route.ts): a schedule is due for a
 * reminder once its next_scheduled_date has arrived, as long as it hasn't
 * already been reminded today (so re-running the cron, or Vercel retrying a
 * slow invocation, doesn't double-send).
 */
export function isReminderDue(
  schedule: { last_reminder_sent_at: string | null },
  today: string,
): boolean {
  if (!schedule.last_reminder_sent_at) return true
  return schedule.last_reminder_sent_at.split("T")[0] !== today
}

const MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, biannual: 6 }

/**
 * The next due date (YYYY-MM-DD) for a schedule, counted from `from` (YYYY-MM-DD).
 * Weekly is 7 days; the others are calendar months, kept on the last day of
 * the month when the target month is shorter (31 Jan + 1 month = 28 Feb).
 * An unknown type is treated as monthly.
 */
export function nextFollowupDate(type: string, from: string): string {
  const d = new Date(`${from}T00:00:00Z`)
  if (type === "weekly") {
    d.setUTCDate(d.getUTCDate() + 7)
  } else {
    const day = d.getUTCDate()
    d.setUTCDate(1)
    d.setUTCMonth(d.getUTCMonth() + (MONTHS[type] ?? 1))
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
    d.setUTCDate(Math.min(day, lastDay))
  }
  return d.toISOString().slice(0, 10)
}
