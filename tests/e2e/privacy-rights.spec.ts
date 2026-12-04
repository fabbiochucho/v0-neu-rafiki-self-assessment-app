import { test, expect } from "@playwright/test"
import { createClient } from "@supabase/supabase-js"
import { TEST_PASSWORD, createUser, db, logIn, seedScreening } from "./helpers"

// Every table that holds something about a person or about staff work. Browsers talk to the
// database with the public key, so the database's own rules (RLS) are what keeps accounts apart.
const TABLES = [
  "profiles", "user_profiles", "assessments", "assessment_results", "assessment_responses", "consents",
  "subscriptions", "payment_transactions", "check_ins", "appointments", "assessment_followup_schedules",
  "organization_members", "organization_result_shares", "kb_questions", "kb_feedback", "telegram_links",
  "telegram_link_codes", "ai_companion_usage", "account_admin_status", "account_notes", "account_tags",
  "abuse_flags", "admin_audit_log", "staff_members", "feature_targets", "newsletter_subscribers", "organization_invitations",
] as const

test("another account can't read or change your data; your export is complete; deleting removes it all", async ({ page, browser }) => {
  test.setTimeout(240_000)
  const owner = await createUser("e2e-owner")
  const other = await createUser("e2e-other")
  const boss = await createUser("e2e-privacy-boss")
  const { assessmentId, profileId } = await seedScreening(owner.id, "high")
  const kept = await seedScreening(other.id, "low")

  // The owner also has: a question sent to a clinician, a linked Telegram chat, an organisation, a staff note.
  const marker = `e2e-private-${Date.now()}`
  const chatId = `77${Date.now()}`
  const ok = async (q: PromiseLike<{ error: { message: string } | null }>) => expect((await q).error).toBeNull()
  await ok(db().from("kb_questions").insert({ user_id: owner.id, channel: "web", question: `Question ${marker}` }))
  await ok(db().from("telegram_links").insert({ chat_id: chatId, user_id: owner.id }))
  const { data: org, error: orgError } = await db().from("organizations").insert({ name: `Org ${marker}`, admin_user_id: boss.id }).select("id").single()
  expect(orgError).toBeNull()
  await ok(db().from("organization_members").insert({ organization_id: org!.id, user_id: owner.id, role: "member" }))
  await ok(db().from("feature_targets").insert({ feature_key: "ai.ask", scope: "user", scope_value: owner.id, enabled: true, updated_by: "e2e" }))

  const mine = [owner.id, owner.email, profileId, assessmentId, marker, chatId]
  const leaks = (what: unknown) => mine.filter((s) => JSON.stringify(what ?? null).includes(s))

  // 1. Straight at the database, as a browser would: signed out, then signed in as someone else.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const signedOut = createClient(url, anonKey, { auth: { persistSession: false } })
  const asOther = createClient(url, anonKey, { auth: { persistSession: false } })
  expect((await asOther.auth.signInWithPassword({ email: other.email, password: TEST_PASSWORD })).error).toBeNull()
  const seen: Record<string, string[]> = {}
  for (const [who, client] of [["signed out", signedOut], ["another account", asOther]] as const) {
    for (const table of TABLES) {
      const { data } = await client.from(table).select("*").limit(1000)
      if (leaks(data).length) seen[`${who}: ${table}`] = leaks(data)
    }
  }
  expect(seen).toEqual({})

  // Writes are refused too: nothing of the owner's changes or disappears.
  await asOther.from("user_profiles").update({ full_name: "Changed by someone else" }).eq("id", profileId)
  await asOther.from("assessment_results").update({ risk_level: "low" }).eq("assessment_id", assessmentId)
  await asOther.from("assessment_results").delete().eq("assessment_id", assessmentId)
  await asOther.from("assessments").delete().eq("id", assessmentId)
  await asOther.from("consents").insert({ user_id: owner.id, consent_type: "ai_companion", consent_version: "1.0" })
  expect((await db().from("user_profiles").select("full_name").eq("id", profileId).single()).data?.full_name).toBe("Seeded Person")
  expect((await db().from("assessment_results").select("risk_level").eq("assessment_id", assessmentId)).data).toEqual([{ risk_level: "high" }])
  expect((await db().from("consents").select("id").eq("user_id", owner.id)).data).toEqual([])

  // 2. Through the site, signed in as the other account: the owner's pages and files don't exist.
  await logIn(page, other.email)
  for (const path of [`/api/assessments/${assessmentId}/report`, `/api/profiles/${profileId}/progress-report`]) {
    const res = await page.request.get(path)
    expect([403, 404], path).toContain(res.status())
    expect(leaks(await res.text()), path).toEqual([])
  }
  for (const [path, data] of [
    [`/api/assessments/${assessmentId}/complete`, {}],
    [`/api/assessments/${assessmentId}/share`, { organization_id: org!.id, consent: true }],
    [`/api/assessments/${assessmentId}/responses`, { question_id: "00000000-0000-4000-8000-000000000000", response_value: "Never" }],
  ] as const) {
    expect([400, 403, 404], path).toContain((await page.request.post(path, { data })).status())
  }
  await page.goto(`/assessment/${assessmentId}/results`)
  await expect(page.getByText("HIGH INDICATION")).toHaveCount(0)
  await page.goto(`/dashboard/profiles/${profileId}/edit`)
  await expect(page.locator('input[value="Seeded Person"]')).toHaveCount(0)
  expect(leaks(await (await page.request.get("/api/account/export")).json())).toEqual([])

  // 3. The owner's own copy has everything.
  const op = await (await browser.newContext()).newPage()
  await logIn(op, owner.email)
  expect((await op.request.post("/api/companion/consent", { data: { agree: true } })).status()).toBe(200)
  const res = await op.request.get("/api/account/export")
  expect(res.status()).toBe(200)
  expect(res.headers()["content-disposition"]).toContain("attachment")
  const copy = await res.json()
  expect(copy.email).toBe(owner.email)
  expect(copy.profiles.map((p: { id: string }) => p.id)).toEqual([profileId])
  expect(copy.screenings[0].results[0]).toMatchObject({ domain_name: "ADHD", risk_level: "high" })
  expect(copy.consents.map((c: { consent_type: string }) => c.consent_type)).toContain("ai_companion")
  expect(copy.questions_sent_to_a_clinician.map((q: { question: string }) => q.question)).toEqual([`Question ${marker}`])
  expect(copy.telegram_chats.map((t: { chat_id: string }) => t.chat_id)).toEqual([chatId])
  expect(JSON.stringify(copy.organisations)).toContain(`Org ${marker}`)
  // And nothing of anyone else's.
  expect(JSON.stringify(copy)).not.toContain(other.id)
  expect(JSON.stringify(copy)).not.toContain(kept.profileId)

  // 4. Deleting: the typed email must match; an organisation's primary admin must hand it over first.
  expect((await op.request.post("/api/account/delete", { data: { email: other.email } })).status()).toBe(400)
  const bp = await (await browser.newContext()).newPage()
  await logIn(bp, boss.email)
  expect((await bp.request.post("/api/account/delete", { data: { email: boss.email } })).status()).toBe(409)
  expect((await op.request.post("/api/account/delete", { data: { email: owner.email } })).status()).toBe(200)

  // Nothing about the owner is left, and they can't sign in.
  const left: Record<string, number> = {}
  const count = async (table: string, column: string, value: string) => {
    const { count: n, error } = await db().from(table).select("*", { count: "exact", head: true }).eq(column, value)
    expect(error, `${table}.${column}`).toBeNull()
    if (n) left[`${table}.${column}`] = n
  }
  await count("profiles", "id", owner.id)
  for (const t of ["user_profiles", "consents", "kb_questions", "telegram_links", "organization_members", "subscriptions", "ai_companion_usage", "check_ins", "organization_result_shares"]) {
    await count(t, "user_id", owner.id)
  }
  await count("assessments", "profile_id", profileId)
  await count("assessment_results", "assessment_id", assessmentId)
  await count("assessment_responses", "assessment_id", assessmentId)
  await count("feature_targets", "scope_value", owner.id)
  expect(left).toEqual({})
  expect((await signedOut.auth.signInWithPassword({ email: owner.email, password: TEST_PASSWORD })).error).not.toBeNull()

  // Other people's data is untouched.
  expect((await db().from("assessment_results").select("risk_level").eq("assessment_id", kept.assessmentId)).data).toEqual([{ risk_level: "low" }])
  expect((await db().from("organizations").select("id").eq("id", org!.id)).data).toHaveLength(1)
})
