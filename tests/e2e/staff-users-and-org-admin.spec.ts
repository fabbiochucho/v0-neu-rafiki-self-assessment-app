import { test, expect } from "@playwright/test"
import { createClient } from "@supabase/supabase-js"
import { TEST_PASSWORD, createUser, cronAuth, db, emailSubjects, logIn, seedScreening, staffPage } from "./helpers"

const publicClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
const canSignIn = async (email: string) => !(await publicClient().auth.signInWithPassword({ email, password: TEST_PASSWORD })).error
const audit = async (actorId: string) =>
  ((await db().from("admin_audit_log").select("action, after").eq("actor_id", actorId)).data ?? []) as { action: string; after: Record<string, unknown> | null }[]

// What staff can do to one account, by role: read-only staff see masked details and can change nothing;
// support can reveal, view (read-only, with a reason), suspend, reset and delete; each step is logged.
test("staff user tools: masked by default, view-as is read-only and logged, suspend locks the account at once, delete is restorable then final", async ({ browser, page, request }) => {
  test.setTimeout(300_000)
  const person = await createUser("e2e-helped")
  const { profileId } = await seedScreening(person.id, "high")
  await logIn(page, person.email)
  const userUrl = `/staff/users/${person.id}`
  const message = (p: typeof page, text: string | RegExp) => expect(p.getByText(text).first()).toBeVisible()

  // Read-only staff: masked email, no actions, no view-as, no export.
  const ro = await staffPage(browser, "read_only")
  await ro.page.goto(userUrl)
  await expect(ro.page.getByText("Account ID")).toBeVisible()
  await expect(ro.page.getByText(person.email)).toHaveCount(0)
  for (const name of ["Suspend", "Send password reset", "Create organisation"]) {
    await expect(ro.page.getByRole("button", { name })).toHaveCount(0)
  }
  await expect(ro.page.getByRole("link", { name: /Reveal name and email/ })).toHaveCount(0)
  expect((await ro.page.goto(`${userUrl}/view?reason=just+looking`))!.status()).toBe(404)
  expect((await ro.page.request.get("/api/staff/users/export")).status()).toBe(404)
  for (const path of ["/staff/features", "/staff/team", "/staff/knowledge", "/staff/audit"]) {
    expect((await ro.page.goto(path))!.status(), path).toBe(404)
  }

  // Support: the email is masked until they ask to see it, and asking is logged.
  const support = await staffPage(browser, "support")
  const sp = support.page
  await sp.goto(userUrl)
  await expect(sp.getByText(person.email)).toHaveCount(0)
  await sp.getByRole("link", { name: /Reveal name and email/ }).click()
  await expect(sp.getByText(person.email)).toBeVisible()
  expect((await audit(support.id)).map((r) => r.action)).toContain("users.reveal_pii")
  // Support can't export the user list or change feature switches.
  expect((await sp.request.get("/api/staff/users/export")).status()).toBe(404)
  expect((await sp.goto("/staff/features"))!.status()).toBe(404)

  // View as: a reason is asked first and logged; the page shows what the account holds, never results.
  await sp.goto(`${userUrl}/view`)
  await expect(sp.getByText("Seeded")).toHaveCount(0)
  await sp.locator("#reason").fill("Support request e2e")
  await sp.getByRole("button", { name: "Continue" }).click()
  await expect(sp.getByRole("status").filter({ hasText: "Read-only. Reason: Support request e2e" })).toBeVisible()
  await expect(sp.getByText(/baseline \(self\) · completed/)).toBeVisible()
  await expect(sp.locator("body")).not.toContainText(/high indication|80%|ADHD/i)
  // Nothing on the page can change the account: no form fields for it at all.
  await expect(sp.locator("main input, main textarea, main select")).toHaveCount(0)
  expect((await audit(support.id)).find((r) => r.action === "users.view_as")?.after).toMatchObject({ reason: "Support request e2e" })

  // Password reset: the person gets an email and is signed out everywhere.
  await sp.goto(userUrl)
  await sp.getByRole("button", { name: "Send password reset" }).click()
  await message(sp, "Reset email sent, and the account is signed out everywhere.")
  await expect.poll(() => emailSubjects(person.email)).toContain("Set a new password for NeuRafiki")
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/auth\/login/)
  await logIn(page, person.email)

  // Suspend: a reason is needed; the open session stops working at once and sign-in is refused.
  await sp.goto(userUrl)
  await sp.locator("#s-reason").fill("e2e suspension")
  await sp.getByRole("button", { name: "Suspend", exact: true }).click()
  await message(sp, "Suspended and signed out everywhere.")
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/auth\/login/)
  expect(await canSignIn(person.email)).toBe(false)
  await sp.getByRole("button", { name: "Lift suspension" }).click()
  await message(sp, "Suspension lifted.")
  expect(await canSignIn(person.email)).toBe(true)

  // Delete: the typed email must match. The account is locked now and can be restored for 30 days.
  const remove = async (typed: string) => {
    await sp.goto(userUrl)
    await sp.getByText("Delete account (restorable for 30 days)").click()
    await sp.locator("#d-reason").fill("e2e request")
    await sp.locator("#d-confirm").fill(typed)
    await sp.getByRole("button", { name: "Delete account", exact: true }).click()
  }
  await remove("someone-else@example.com")
  await message(sp, "Type the account's email exactly to delete it.")
  expect(await canSignIn(person.email)).toBe(true)
  await remove(person.email)
  await message(sp, /Scheduled for permanent deletion on/)
  expect(await canSignIn(person.email)).toBe(false)
  // The daily job leaves it alone while the 30 days run.
  expect((await request.get("/api/cron/purge-accounts", { headers: cronAuth })).status()).toBe(200)
  expect((await db().from("user_profiles").select("id").eq("id", profileId)).data).toHaveLength(1)
  await sp.getByRole("button", { name: "Restore account" }).click()
  await message(sp, "Account restored and can sign in again.")
  expect(await canSignIn(person.email)).toBe(true)

  // Deleted again and the 30 days over: the daily job removes the account and its data for good.
  await remove(person.email)
  await message(sp, /Scheduled for permanent deletion on/)
  expect((await db().from("account_admin_status").update({ delete_after: new Date(Date.now() - 60_000).toISOString() }).eq("user_id", person.id)).error).toBeNull()
  expect((await request.get("/api/cron/purge-accounts", { headers: cronAuth })).status()).toBe(200)
  expect((await db().from("profiles").select("id").eq("id", person.id)).data).toEqual([])
  expect((await db().from("user_profiles").select("id").eq("id", profileId)).data).toEqual([])
  expect((await db().from("admin_audit_log").select("action").eq("target_id", person.id).eq("action", "users.purge")).data).toHaveLength(1)

  expect((await audit(support.id)).map((r) => r.action)).toEqual(
    expect.arrayContaining(["users.force_password_reset", "users.suspend", "users.unsuspend", "users.soft_delete", "users.restore"]),
  )

  // An owner can export the user list (it contains emails), and that is logged.
  const owner = await staffPage(browser, "super_admin")
  const csv = await owner.page.request.get("/api/staff/users/export")
  expect(csv.status()).toBe(200)
  expect(await csv.text()).toContain(support.email)
  expect((await audit(owner.id)).map((r) => r.action)).toContain("users.export")
})

// What an organisation's admin can do, and what nobody else can.
test("organisation admin tools: only its admins manage members; results stay private; hand-over, export and closing", async ({ page, browser, request }) => {
  test.setTimeout(240_000)
  const boss = await createUser("e2e-org-boss")
  const member = await createUser("e2e-org-member")
  const outsider = await createUser("e2e-org-outsider")
  const { assessmentId, profileId } = await seedScreening(member.id, "high")
  const { data: org, error } = await db().from("organizations").insert({ name: `E2E Clinic ${Date.now()}`, admin_user_id: boss.id, org_type: "clinic" }).select("id").single()
  expect(error).toBeNull()
  const orgId = org!.id as string
  expect((await db().from("organization_members").insert({ organization_id: orgId, user_id: boss.id, role: "admin" })).error).toBeNull()
  const members = `/api/admin/organizations/${orgId}/members`
  const signedIn = async (email: string) => {
    const p = await (await browser.newContext()).newPage()
    await logIn(p, email)
    return p
  }

  // Someone outside the organisation can do nothing with it.
  const op = await signedIn(outsider.email)
  expect((await op.request.get(members)).status()).toBe(403)
  expect((await op.request.post(members, { data: { email: outsider.email, role: "admin" } })).status()).toBe(403)
  expect((await op.request.post(`/api/admin/organizations/${orgId}/bulk-enroll`, { data: { rows: [{ email: outsider.email, name: "X" }] } })).status()).toBe(403)
  for (const path of ["export", "transfer", "closure"]) {
    const res = path === "export" ? await op.request.get(`/api/organizations/${orgId}/${path}`) : await op.request.post(`/api/organizations/${orgId}/${path}`, { data: { user_id: outsider.id } })
    expect(res.status(), path).toBe(403)
  }
  expect((await db().from("organization_members").select("id").eq("organization_id", orgId)).data).toHaveLength(1)

  // The admin invites people by email. Nobody is added: each person must accept first.
  await logIn(page, boss.email)
  await page.goto("/admin")
  await expect(page.getByText("You don't administer an organisation")).toHaveCount(0)
  const decliner = await createUser("e2e-org-decliner")
  const leaver = await createUser("e2e-org-leaver")
  const noAccount = `e2e-no-account-${Date.now()}@example.com`
  const bulkEmail = `e2e-bulk-${Date.now()}@example.com`
  expect((await page.request.post(members, { data: { email: "not-an-email" } })).status()).toBe(400)
  // The reply is the same whether or not the email has an account, so it can't be used to find out who does.
  const hasAccount = await page.request.post(members, { data: { email: member.email } })
  const hasNone = await page.request.post(members, { data: { email: noAccount } })
  expect([hasAccount.status(), await hasAccount.json()]).toEqual([201, { ok: true }])
  expect([hasNone.status(), await hasNone.json()]).toEqual([201, { ok: true }])
  for (const email of [decliner.email, leaver.email]) expect((await page.request.post(members, { data: { email } })).status()).toBe(201)
  const bulk = await (
    await page.request.post(`/api/admin/organizations/${orgId}/bulk-enroll`, { data: { rows: [{ email: bulkEmail }, { email: "not-an-email" }] } })
  ).json()
  expect(bulk).toMatchObject({ successful: 1, failed: 1 })

  type Listed = { members: { id: string; email: string }[]; pending: { id: string; email: string }[] }
  const listed = async () => (await (await page.request.get(members)).json()) as Listed
  let list = await listed()
  expect(list.members.map((m) => m.email)).toEqual([boss.email])
  expect(list.pending.map((p) => p.email).sort()).toEqual([member.email, noAccount, decliner.email, leaver.email, bulkEmail].sort())
  // No account is created for an invited email.
  expect(await canSignIn(noAccount)).toBe(false)
  await expect.poll(() => emailSubjects(member.email)).toEqual(expect.arrayContaining([expect.stringMatching(/^You're invited to join E2E Clinic/)]))
  // Inviting the same person again changes nothing and sends no second email.
  expect((await page.request.post(members, { data: { email: member.email } })).status()).toBe(201)
  expect((await emailSubjects(member.email)).filter((x) => x.startsWith("You're invited"))).toHaveLength(1)

  // The admin can cancel an invitation.
  expect((await page.request.delete(`${members}?invitationId=${list.pending.find((p) => p.email === noAccount)!.id}`)).status()).toBe(200)

  // Someone else sees no invitation; an invited person is not a member, and not an admin, until they accept.
  await op.goto("/account")
  await expect(op.getByText("Organisation invitations")).toHaveCount(0)
  const mp = await signedIn(member.email)
  expect((await mp.request.get(members)).status()).toBe(403)
  expect((await db().from("organization_members").select("id").eq("organization_id", orgId)).data).toHaveLength(1)

  // Accept, decline and leave, on the Account page.
  await mp.goto("/account")
  await mp.getByRole("button", { name: /^Accept the invitation from E2E Clinic/ }).click()
  await expect(mp.getByText("Organisation invitations")).toHaveCount(0)
  await expect(mp.getByText("Organisations you belong to")).toBeVisible()
  const dp = await signedIn(decliner.email)
  await dp.goto("/account")
  await dp.getByRole("button", { name: /^Decline the invitation from E2E Clinic/ }).click()
  await expect(dp.getByText("Organisation invitations")).toHaveCount(0)
  await expect(dp.getByText("Organisations you belong to")).toHaveCount(0)
  const lp = await signedIn(leaver.email)
  await lp.goto("/account")
  await lp.getByRole("button", { name: /^Accept the invitation from E2E Clinic/ }).click()
  await lp.getByRole("button", { name: /^Leave E2E Clinic/ }).click()
  await expect(lp.getByText("Organisations you belong to")).toHaveCount(0)

  list = await listed()
  expect(list.members.map((m) => m.email).sort()).toEqual([boss.email, member.email].sort())
  expect(list.pending.map((p) => p.email)).toEqual([bulkEmail])
  const row = (email: string) => list.members.find((m) => m.email === email)!

  // An ordinary member is not an admin of it.
  expect((await mp.request.get(members)).status()).toBe(403)
  expect((await mp.request.get(`/api/organizations/${orgId}/export`)).status()).toBe(403)

  // Being someone's organisation admin gives no access to their screenings or results.
  const asBoss = publicClient()
  expect((await asBoss.auth.signInWithPassword({ email: boss.email, password: TEST_PASSWORD })).error).toBeNull()
  for (const table of ["assessments", "assessment_results", "assessment_responses", "user_profiles"]) {
    const { data } = await asBoss.from(table).select("*").limit(1000)
    const text = JSON.stringify(data ?? [])
    expect(text.includes(assessmentId) || text.includes(profileId), table).toBe(false)
  }
  expect([403, 404]).toContain((await page.request.get(`/api/assessments/${assessmentId}/report`)).status())

  // The organisation's own export lists members and no health data.
  const exported = await page.request.get(`/api/organizations/${orgId}/export`)
  expect(exported.status()).toBe(200)
  const exportText = await exported.text()
  expect(exportText).toContain(member.email)
  expect(exportText).not.toMatch(/risk_level|percentage_score|response_value/)

  // The primary admin can't be removed or demoted, can't close while others are members, and can't delete their account.
  expect((await page.request.delete(`${members}?memberId=${row(boss.email).id}`)).status()).toBe(409)
  expect((await page.request.patch(members, { data: { memberId: row(boss.email).id, role: "member" } })).status()).toBe(409)
  expect((await page.request.post(`/api/organizations/${orgId}/closure`)).status()).toBe(409)
  expect((await page.request.post("/api/account/delete", { data: { email: boss.email } })).status()).toBe(409)

  // Hand-over: only to an existing member. Afterwards the old admin is no longer in charge and can leave.
  expect((await page.request.post(`/api/organizations/${orgId}/transfer`, { data: { user_id: outsider.id } })).status()).toBe(400)
  expect((await page.request.post(`/api/organizations/${orgId}/transfer`, { data: { user_id: member.id } })).status()).toBe(200)
  expect((await db().from("organizations").select("admin_user_id").eq("id", orgId).single()).data?.admin_user_id).toBe(member.id)
  expect((await page.request.get(`/api/organizations/${orgId}/export`)).status()).toBe(403)
  expect((await page.request.post("/api/account/delete", { data: { email: boss.email } })).status()).toBe(200)
  expect((await db().from("organizations").select("id").eq("id", orgId)).data).toHaveLength(1)

  // The new admin closes the organisation: 30 days' notice, can be cancelled. Open invitations go with it.
  const closing = await (await mp.request.post(`/api/organizations/${orgId}/closure`)).json()
  const days = (new Date(closing.closing_at).getTime() - Date.now()) / 86_400_000
  expect(days).toBeGreaterThan(29)
  expect(days).toBeLessThan(31)
  expect((await mp.request.delete(`/api/organizations/${orgId}/closure`)).status()).toBe(200)
  expect((await db().from("organizations").select("closing_at").eq("id", orgId).single()).data?.closing_at).toBeNull()

  // Closed and the 30 days over: the organisation goes; the member's own account and screening stay.
  expect((await mp.request.post(`/api/organizations/${orgId}/closure`)).status()).toBe(200)
  expect((await db().from("organizations").update({ closing_at: new Date(Date.now() - 60_000).toISOString() }).eq("id", orgId)).error).toBeNull()
  expect((await request.get("/api/cron/followup-reminders", { headers: cronAuth })).status()).toBe(200)
  expect((await db().from("organizations").select("id").eq("id", orgId)).data).toEqual([])
  expect((await db().from("organization_members").select("id").eq("organization_id", orgId)).data).toEqual([])
  expect((await db().from("assessment_results").select("risk_level").eq("assessment_id", assessmentId)).data).toEqual([{ risk_level: "high" }])
  expect(await canSignIn(member.email)).toBe(true)
})
