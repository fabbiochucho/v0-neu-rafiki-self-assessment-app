import { NextResponse, type NextRequest } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { sendEmail } from "@/lib/email/mailer"
import { isReminderDue } from "@/lib/assessment/followups"
import { closeDueOrganizations } from "@/lib/organizations"
import { isCronRequest } from "@/lib/cron-auth"
import { followUpAllowed } from "@/lib/entitlements"

// Reads no cookies()/headers() from next/headers (createServiceRoleClient()
// doesn't touch the request at all), so without this Next.js would treat it
// as static and prerender+cache a single snapshot at build time instead of
// re-running it on every cron invocation.
export const dynamic = "force-dynamic"

/**
 * Runs on a Vercel Cron schedule (see vercel.json) to email a reminder for
 * every active follow-up schedule whose next_scheduled_date has arrived.
 * Uses the service-role client because this has no user session to scope
 * RLS to -- it's a trusted backend job, not a user request.
 *
 * Refuses every call unless it carries `Authorization: Bearer ${CRON_SECRET}`
 * (lib/cron-auth.ts), including when CRON_SECRET is not set.
 */
export async function GET(request: NextRequest) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const supabase = createServiceRoleClient()
  const today = new Date().toISOString().split("T")[0]

  // Also runs the daily organisation-closure sweep (30-day grace period,
  // lib/organizations.ts), so it needs no cron job of its own.
  const closedOrganizations = await closeDueOrganizations(supabase).catch((e) => {
    console.error("[cron/followup-reminders] organisation closure sweep failed:", e)
    return [] as string[]
  })

  const { data: schedules, error } = await supabase
    .from("assessment_followup_schedules")
    .select(
      `
        id,
        followup_type,
        next_scheduled_date,
        last_reminder_sent_at,
        user_profiles (
          user_id,
          full_name,
          preferred_name,
          profiles ( email )
        )
      `,
    )
    .eq("status", "active")
    .lte("next_scheduled_date", today)

  if (error) {
    console.error("[cron/followup-reminders] failed to load due schedules:", error)
    return NextResponse.json({ error: "Failed to load due schedules" }, { status: 500 })
  }

  const due = (schedules || []).filter((schedule: any) => isReminderDue(schedule, today))

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "")
  const results: { scheduleId: string; sent: boolean }[] = []

  // Follow-up reminders are Premium: someone on the free plan can't open the page to pause them, so don't email them.
  const allowed = new Map<string, boolean>()
  for (const schedule of due as any[]) {
    const profile = schedule.user_profiles
    const ownerId = profile?.user_id as string | undefined
    if (ownerId && !allowed.has(ownerId)) allowed.set(ownerId, await followUpAllowed(supabase, ownerId))
    if (ownerId && !allowed.get(ownerId)) continue
    const email = profile?.profiles?.email
    if (!email) {
      console.warn(`[cron/followup-reminders] schedule ${schedule.id} has no resolvable account email, skipping`)
      continue
    }

    const respondentName = profile?.preferred_name || profile?.full_name || "your profile"
    const dashboardLink = siteUrl ? `${siteUrl}/dashboard/followups` : "/dashboard/followups"

    const { sent } = await sendEmail({
      to: email,
      subject: `Your ${schedule.followup_type} follow-up assessment is due`,
      text: `It's time for ${respondentName}'s ${schedule.followup_type} follow-up assessment on NeuRafiki.\n\nComplete it here: ${dashboardLink}\n\nIf you no longer wish to receive these reminders, you can pause or cancel this follow-up schedule from your dashboard.`,
    })

    if (sent) {
      const { error: updateError } = await supabase
        .from("assessment_followup_schedules")
        .update({ last_reminder_sent_at: new Date().toISOString() })
        .eq("id", schedule.id)

      if (updateError) {
        console.error(`[cron/followup-reminders] sent email but failed to mark schedule ${schedule.id}:`, updateError)
      }
    }

    results.push({ scheduleId: schedule.id, sent })
  }

  return NextResponse.json({ checked: due.length, sent: results.filter((r) => r.sent).length, results, closedOrganizations })
}
