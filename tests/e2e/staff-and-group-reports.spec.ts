import { test, expect } from "@playwright/test"
import { createUser, cronAuth, db, logIn, seedScreening, totp } from "./helpers"

// The staff panel and organisation group reports, end to end:
// staff sign in with 2FA, create a school for a person and switch reports on for it; the
// school's admin accepts the terms; members share; the monthly job makes rounded totals.
test("staff set up a school; its admin sees only rounded group totals", async ({ browser, page, request }) => {
  test.setTimeout(240_000)
  const staff = await createUser("e2e-staff")
  const boss = await createUser("e2e-orgadmin")

  // Someone who is not staff gets nothing from the staff panel.
  await logIn(page, boss.email)
  await page.goto("/staff")
  await expect(page.getByRole("heading", { name: "Staff dashboard" })).toHaveCount(0)
  expect((await page.request.get("/api/staff/users/export")).status()).toBe(404)

  // Staff: password alone is not enough, the panel asks for a 2FA code.
  const { error: staffError } = await db()
    .from("staff_members")
    .insert({ user_id: staff.id, email: staff.email, role: "super_admin", added_by: "e2e" })
  expect(staffError).toBeNull()
  const sp = await (await browser.newContext()).newPage()
  await logIn(sp, staff.email)
  await sp.goto("/staff")
  await expect(sp).toHaveURL(/\/staff\/verify/)
  const secret = await sp.locator("code").first().innerText()
  await sp.getByLabel("6-digit code").fill(totp(secret))
  await sp.getByRole("button", { name: "Continue" }).click()
  await expect(sp.getByRole("heading", { name: "Staff dashboard" })).toBeVisible()

  // Staff create the organisation (people can't create their own) and set its kind.
  await sp.goto(`/staff/users/${boss.id}`)
  await sp.getByLabel("New organisation run by this person").fill("E2E School")
  await sp.locator("#org-type").selectOption("school")
  await sp.getByRole("button", { name: "Create organisation" }).click()
  await expect
    .poll(async () => (await db().from("organizations").select("id").eq("admin_user_id", boss.id).maybeSingle()).data?.id ?? null)
    .not.toBeNull()
  const { data: org } = await db().from("organizations").select("id, org_type").eq("admin_user_id", boss.id).single()
  expect(org!.org_type).toBe("school")
  const orgId = org!.id as string

  // Before staff switch reports on, the admin is told they are not available.
  await page.goto("/admin/reports")
  await expect(page.getByRole("heading", { name: "Group reports" })).toBeVisible()
  await expect(page.getByLabel(/I accept these terms/)).toHaveCount(0)

  // Staff switch group reports on for this one organisation.
  await sp.goto("/staff/features")
  await sp.locator('[id="sc-org.reports"]').selectOption("organization")
  await sp.locator('[id="va-org.reports"]').fill(orgId)
  await sp.locator('[id="st-org.reports"]').selectOption("on")
  await sp.locator("form", { has: sp.locator('[id="va-org.reports"]') }).getByRole("button", { name: "Add rule" }).click()
  await expect
    .poll(async () => (await db().from("feature_targets").select("enabled").eq("feature_key", "org.reports").eq("scope_value", orgId)).data?.length)
    .toBe(1)

  // Every staff change is in the audit log, and the log can't be edited, even with the service role.
  const { data: log } = await db().from("admin_audit_log").select("action").eq("actor_id", staff.id)
  expect((log ?? []).map((r) => r.action)).toEqual(
    expect.arrayContaining(["staff.session_start", "organizations.create", "features.target"]),
  )
  expect((await db().from("admin_audit_log").delete().eq("actor_id", staff.id)).error).not.toBeNull()
  await sp.goto("/staff/audit")
  await expect(sp.getByText("organizations.create").first()).toBeVisible()

  // Eleven members with a finished screening each.
  const levels = ["low", "low", "low", "low", "low", "low", "moderate", "moderate", "moderate", "high", "high"] as const
  const members = []
  for (const level of levels) {
    const m = await createUser("e2e-member")
    const { assessmentId, profileId } = await seedScreening(m.id, level)
    members.push({ ...m, level, assessmentId, profileId })
  }
  expect(
    (await db().from("organization_members").insert(members.map((m) => ({ organization_id: orgId, user_id: m.id, role: "member" })))).error,
  ).toBeNull()

  // Until the admin accepts the terms, a member cannot share.
  const first = members[0]
  const mp = await (await browser.newContext()).newPage()
  await logIn(mp, first.email)
  const share = (assessmentId: string) =>
    mp.request.post(`/api/assessments/${assessmentId}/share`, { data: { organization_id: orgId, consent: true } })
  // ponytail: the app caches a switch for 30 seconds per server, so wait for the new rule to be seen.
  await expect.poll(async () => (await page.reload(), await page.getByLabel(/I accept these terms/).count()), { timeout: 45_000 }).toBe(1)
  expect((await share(first.assessmentId)).status()).toBe(403)

  // The admin accepts the terms for the organisation.
  await page.getByLabel(/I accept these terms/).check()
  await page.getByRole("button", { name: "Accept terms" }).click()
  await expect
    .poll(async () => (await db().from("organizations").select("reports_terms_accepted_by").eq("id", orgId).single()).data?.reports_terms_accepted_by)
    .toBe(boss.id)

  // Sharing: needs the tick, only your own screening, only as a member.
  expect((await mp.request.post(`/api/assessments/${first.assessmentId}/share`, { data: { organization_id: orgId } })).status()).toBe(400)
  expect((await share(members[1].assessmentId)).status()).toBe(404) // someone else's screening
  expect((await sp.request.post(`/api/assessments/${first.assessmentId}/share`, { data: { organization_id: orgId, consent: true } })).status()).toBe(404)
  const shared = await share(first.assessmentId)
  expect(shared.status()).toBe(200)
  const { data: row } = await db().from("organization_result_shares").select("risk_level, consent_text").eq("user_id", first.id).single()
  expect(row!.risk_level).toBe("low") // read from the results on the server, not sent by the browser
  expect(row!.consent_text).toContain("E2E School")

  // The other ten share too (written directly: the route is covered above).
  expect(
    (
      await db()
        .from("organization_result_shares")
        .insert(
          members.slice(1).map((m) => ({
            organization_id: orgId,
            user_id: m.id,
            profile_id: m.profileId,
            assessment_id: m.assessmentId,
            domain_name: "ADHD",
            risk_level: m.level,
            consent_version: "e2e",
            consent_text: "e2e",
          })),
        )
    ).error,
  ).toBeNull()

  // The monthly job: refuses callers without the cron secret, then makes the totals.
  expect((await request.get("/api/cron/purge-accounts?org_reports=1")).status()).toBe(401)
  expect((await request.get("/api/cron/purge-accounts?org_reports=1", { headers: cronAuth })).status()).toBe(200)

  // What the admin can see: 11 people shown as 10, every number a multiple of 5.
  const { data: totals } = await db().from("organization_report_snapshots").select("*").eq("organization_id", orgId)
  expect(totals).toHaveLength(1)
  const t = totals![0]
  expect(t.domain_name).toBe("ADHD")
  expect(t.people).toBe(10)
  for (const n of [t.low, t.moderate, t.high]) expect(n % 5).toBe(0)
  await page.reload()
  await expect(page.getByRole("rowheader", { name: "ADHD" })).toBeVisible()

  // Stop sharing removes the row at once; leaving the organisation removes a member's shares.
  expect((await mp.request.delete(`/api/assessments/${first.assessmentId}/share`, { data: { organization_id: orgId } })).status()).toBe(200)
  await db().from("organization_members").delete().eq("organization_id", orgId).eq("user_id", members[1].id)
  const { data: left } = await db().from("organization_result_shares").select("user_id").eq("organization_id", orgId)
  expect(left).toHaveLength(9)
})
