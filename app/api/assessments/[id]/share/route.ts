import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { getOwnedAssessment } from "@/lib/assessment/authorize"
import { profileAge } from "@/lib/assessment/journey"
import { REPORT_ORG_COLUMNS, SHARE_CONSENT_VERSION, reportsOn, shareConsentText } from "@/lib/org-reports"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * POST { organization_id }: share a summary of this screening (area and
 * indication level only) with an organisation the person belongs to.
 * DELETE { organization_id }: stop sharing it.
 *
 * The level is read from the results here on the server, so a client can't
 * send a made-up one, and the row is written with the service role only after
 * every check passes: the screening is theirs and complete, they are a member,
 * staff have switched reports on for that organisation, and its admin has accepted the report terms.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const orgId = body.organization_id
  if (typeof orgId !== "string" || !UUID.test(orgId) || body.consent !== true) {
    return NextResponse.json({ error: "Tick the box to share." }, { status: 400 })
  }

  const assessment = await getOwnedAssessment(supabase, id, user.id)
  if (!assessment || assessment.status !== "completed") return NextResponse.json({ error: "Assessment not found." }, { status: 404 })

  // RLS lets a person read only their own membership rows.
  const { data: membership } = await supabase
    .from("organization_members")
    .select("id")
    .eq("organization_id", orgId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!membership) return NextResponse.json({ error: "You aren't a member of that organisation." }, { status: 403 })

  const service = createServiceRoleClient()
  const { data: org } = await service.from("organizations").select(REPORT_ORG_COLUMNS).eq("id", orgId).maybeSingle()
  if (!org || !(await reportsOn(org))) return NextResponse.json({ error: "Sharing isn't available for that organisation." }, { status: 403 })

  const { data: results } = await supabase.from("assessment_results").select("domain_name, risk_level").eq("assessment_id", id)
  if (!results?.length) return NextResponse.json({ error: "This assessment has no results to share." }, { status: 409 })

  const profile = assessment.user_profiles as { age?: number | null; date_of_birth?: string | null } | null
  const age = profileAge(profile)
  const consentText = shareConsentText(org.name, age > 0 && age < 18)
  const { error } = await service.from("organization_result_shares").upsert(
    results.map((r) => ({
      organization_id: org.id,
      user_id: user.id,
      profile_id: assessment.profile_id,
      assessment_id: id,
      domain_name: r.domain_name,
      risk_level: r.risk_level,
      consent_version: SHARE_CONSENT_VERSION,
      consent_text: consentText,
    })),
    { onConflict: "organization_id,assessment_id,domain_name" },
  )
  if (error) {
    console.error("[assessments/share] insert failed:", error.message)
    return NextResponse.json({ error: "Couldn't save your choice. Nothing was shared." }, { status: 500 })
  }
  return NextResponse.json({ shared: true })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  if (typeof body.organization_id !== "string" || !UUID.test(body.organization_id) || !UUID.test(id)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
  // The person's own session: RLS only lets them delete their own shares.
  const { error } = await supabase
    .from("organization_result_shares")
    .delete()
    .eq("assessment_id", id)
    .eq("organization_id", body.organization_id)
    .eq("user_id", user.id)
  if (error) return NextResponse.json({ error: "Couldn't stop sharing. Please try again." }, { status: 500 })
  return NextResponse.json({ shared: false })
}
