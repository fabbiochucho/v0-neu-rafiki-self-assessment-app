import { NextResponse } from "next/server"
import { isCronRequest } from "@/lib/cron-auth"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { deleteAccountData, isOrganisationAdmin } from "@/lib/account-deletion"
import { logAdminAction } from "@/lib/staff/audit"
import { retentionCutoff } from "@/lib/ask/questions"
import { runMonthlyOrgReports } from "@/lib/org-reports"

export const dynamic = "force-dynamic"
export const maxDuration = 300

// Daily: permanently deletes accounts staff soft-deleted more than 30 days ago and didn't restore,
// and questions sent to a clinician that are older than 3 months (verified answers spec 3.3).
// Also clears free-text feedback under answers after 3 months.
export async function GET(request: Request) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = createServiceRoleClient()
  const { count: questionsDeleted, error: qErr } = await db
    .from("kb_questions")
    .delete({ count: "exact" })
    .lt("created_at", retentionCutoff().toISOString())
  if (qErr) console.error("Purge: kb_questions delete failed", qErr.message)
  // Free-text feedback under answers is kept 3 months too; the two fixed answers stay (they identify nobody).
  const { error: fErr } = await db
    .from("kb_feedback")
    .update({ next_step_other: null })
    .lt("created_at", retentionCutoff().toISOString())
    .not("next_step_other", "is", null)
  if (fErr) console.error("Purge: kb_feedback clear failed", fErr.message)
  const { data: due, error } = await db
    .from("account_admin_status")
    .select("user_id, deleted_at, deleted_reason, updated_by")
    .not("deleted_at", "is", null)
    .lte("delete_after", new Date().toISOString())
    .limit(100)
  if (error) return NextResponse.json({ error: "Couldn't load accounts to purge." }, { status: 500 })

  let purged = 0
  for (const row of due ?? []) {
    // An organisation's primary admin must hand it over first; staff see these on /staff/health.
    if (await isOrganisationAdmin(db, row.user_id)) {
      console.error("Purge skipped: account is an organisation's primary admin", row.user_id)
      continue
    }
    try {
      await deleteAccountData(db, row.user_id)
      purged++
      await logAdminAction({ userId: null, email: "system:purge" }, "users.purge", {
        type: "user",
        id: row.user_id,
        before: { deleted_at: row.deleted_at, deleted_by: row.updated_by, reason: row.deleted_reason },
      })
    } catch (e) {
      console.error("Purge failed for one account:", e)
    }
  }
  // On the 1st: this month's group totals for organisations (lib/org-reports.ts). No schedule of its own.
  // ponytail: a failed run on the 1st skips that month; call this route with ?org_reports=1 to run it by hand.
  let orgReports: Awaited<ReturnType<typeof runMonthlyOrgReports>> | null = null
  if (new Date().getUTCDate() === 1 || new URL(request.url).searchParams.get("org_reports") === "1") {
    try {
      orgReports = await runMonthlyOrgReports(db)
    } catch (e) {
      console.error("Monthly organisation reports failed:", e)
    }
  }
  return NextResponse.json({ due: due?.length ?? 0, purged, questionsDeleted: questionsDeleted ?? 0, orgReports })
}
