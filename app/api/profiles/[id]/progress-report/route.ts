import { NextResponse, type NextRequest } from "next/server"
import { renderToBuffer } from "@react-pdf/renderer"
import { createClient } from "@/lib/supabase/server"
import { informantLabelForRespondentType } from "@/lib/assessment/journey"
import { loadProfileProgress } from "@/lib/assessment/progress"
import { ProgressReportDocument } from "@/lib/pdf/progress-report"
import { followUpAllowed } from "@/lib/entitlements"

/**
 * GET: a PDF of one profile's completed screenings over time. The profile must
 * belong to the signed-in person (loadProfileProgress filters by user_id, on
 * top of RLS); anything else is a 404 so profile ids can't be probed.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  if (!(await followUpAllowed(supabase, user.id))) return NextResponse.json({ error: "Progress reports are part of Premium" }, { status: 403 })

  const loaded = /^[0-9a-f-]{36}$/i.test(id) ? await loadProfileProgress(supabase, user.id, id) : null
  if (!loaded || loaded.screenings.length === 0) return NextResponse.json({ error: "No completed screenings found" }, { status: 404 })

  const pdf = await renderToBuffer(
    ProgressReportDocument({
      data: {
        name: loaded.name,
        progress: loaded.progress,
        screenings: loaded.screenings.map((s) => ({
          ...s,
          date: new Date(s.completed_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
          answeredBy: informantLabelForRespondentType(s.respondent_type).toLowerCase(),
        })),
      },
    }),
  )

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="neurafiki-progress-report-${new Date().toISOString().slice(0, 10)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  })
}
