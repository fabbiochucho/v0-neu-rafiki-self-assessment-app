import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient, getAssessmentEncryptionKey } from "@/lib/supabase/service"

export const dynamic = "force-dynamic"

// GET /api/account/export -- the signed-in person's own data as one JSON file
// (the "copy of your data" right in the privacy notice). Everything is read
// through the person's own session and filtered to their account; the service
// role is used only to decrypt answers of screenings already shown to be theirs.
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 })

  const rows = async (query: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, what: string) => {
    const { data, error } = await query
    if (error) console.error(`[account/export] ${what} failed:`, error.message)
    return (data ?? []) as Record<string, any>[]
  }

  const account = await rows(supabase.from("profiles").select("*").eq("id", user.id), "account")
  const profiles = await rows(supabase.from("user_profiles").select("*").eq("user_id", user.id), "profiles")
  const profileIds = profiles.map((p) => p.id)
  const assessments = await rows(supabase.from("assessments").select("*").in("profile_id", profileIds), "screenings")
  const assessmentIds = assessments.map((a) => a.id)

  const [results, schedules, appointments, consents, checkIns, subscriptions, payments, orgShares] = await Promise.all([
    rows(
      supabase
        .from("assessment_results")
        .select("assessment_id, domain_name, total_score, max_possible_score, percentage_score, risk_level, created_at")
        .in("assessment_id", assessmentIds),
      "results",
    ),
    rows(supabase.from("assessment_followup_schedules").select("*").in("profile_id", profileIds), "follow-ups"),
    rows(supabase.from("appointments").select("*").in("profile_id", profileIds), "appointments"),
    rows(supabase.from("consents").select("*").eq("user_id", user.id), "consents"),
    rows(
      supabase.from("check_ins").select("id, goal_title, learner_ref, frequency_score, created_at, shared_at").eq("user_id", user.id),
      "check-ins",
    ),
    rows(supabase.from("subscriptions").select("*").eq("user_id", user.id), "subscriptions"),
    rows(supabase.from("payment_transactions").select("*").eq("user_id", user.id), "payments"),
    rows(supabase.from("organization_result_shares").select("*").eq("user_id", user.id), "organisation shares"),
  ])

  // These three tables are closed to browsers (service role only), so they are read with the
  // service role, always filtered to this account.
  let askQuestions: Record<string, any>[] = []
  let telegram: Record<string, any>[] = []
  let memberships: Record<string, any>[] = []
  let invitations: Record<string, any>[] = []
  try {
    const service = createServiceRoleClient()
    ;[askQuestions, telegram, memberships, invitations] = await Promise.all([
      rows(
        service.from("kb_questions").select("question, language, channel, status, expert_answer, created_at, answered_at").eq("user_id", user.id),
        "questions sent to a clinician",
      ),
      rows(service.from("telegram_links").select("chat_id, linked_at").eq("user_id", user.id), "telegram"),
      rows(service.from("organization_members").select("organization_id, role, organizations(name)").eq("user_id", user.id), "organisations"),
      rows(
        service.from("organization_invitations").select("role, created_at, expires_at, organizations(name)").eq("email", (user.email ?? "").toLowerCase()),
        "organisation invitations",
      ),
    ])
  } catch {
    // Reported below with the answers note: the same missing configuration causes both.
  }

  // Answers are encrypted at rest; decrypt them one by one, as the scoring route does.
  // ponytail: one call per answer, 20 at a time. Add a batch decrypt function if exports get slow.
  let answers: Record<string, any>[] = []
  let answersNote: string | undefined
  try {
    const service = createServiceRoleClient()
    const key = getAssessmentEncryptionKey()
    const responseRows = await rows(
      service.from("assessment_responses").select("id, assessment_id, question_id").in("assessment_id", assessmentIds),
      "answers",
    )
    const questions = await rows(
      supabase.from("questions").select("id, question_text").in("id", [...new Set(responseRows.map((r) => r.question_id))]),
      "questions",
    )
    const text = new Map(questions.map((q) => [q.id, q.question_text]))
    for (let i = 0; i < responseRows.length; i += 20) {
      const chunk = await Promise.all(
        responseRows.slice(i, i + 20).map(async (r) => {
          const { data } = await service.rpc("get_assessment_response", { p_response_id: r.id, p_key: key })
          return { assessment_id: r.assessment_id, question: text.get(r.question_id) ?? r.question_id, answer: typeof data === "string" ? data : null }
        }),
      )
      answers = answers.concat(chunk)
    }
  } catch {
    answersNote = "Your answers could not be included this time. Please try again, or email us for a copy."
  }

  const body = {
    exported_at: new Date().toISOString(),
    note: "A copy of the data NeuRafiki holds for your account. Assessment results are not a diagnosis.",
    email: user.email,
    account,
    profiles,
    screenings: assessments.map((a) => ({
      ...a,
      results: results.filter((r) => r.assessment_id === a.id),
      answers: answers.filter((r) => r.assessment_id === a.id).map(({ question, answer }) => ({ question, answer })),
    })),
    ...(answersNote && { answers_note: answersNote }),
    follow_up_schedules: schedules,
    appointments,
    consents,
    check_ins: checkIns,
    subscriptions,
    payments,
    shared_with_organisations: orgShares,
    organisations: memberships,
    organisation_invitations: invitations,
    questions_sent_to_a_clinician: askQuestions,
    telegram_chats: telegram,
  }

  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="neurafiki-data-${body.exported_at.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  })
}
