import { test, expect, type Page } from "@playwright/test"
import { TEST_PASSWORD, createUser, db, emailSubjects, logIn, staffPage } from "./helpers"

const audit = async (actorId: string) =>
  ((await db().from("admin_audit_log").select("action, after").eq("actor_id", actorId)).data ?? []) as { action: string; after: Record<string, unknown> | null }[]
const actions = async (actorId: string) => (await audit(actorId)).map((r) => r.action)
const says = (p: Page, text: string | RegExp) => expect(p.getByText(text).first()).toBeVisible()

// Who may add staff, and the notes, tags and bulk tools support uses on accounts.
test("staff team, notes, tags and bulk actions: only the right role, every change logged", async ({ browser }) => {
  test.setTimeout(300_000)
  const boss = await staffPage(browser, "super_admin")
  const support = await staffPage(browser, "support")
  const readOnly = await staffPage(browser, "read_only")
  const newcomer = await createUser("e2e-new-staff")
  const role = async () => (await db().from("staff_members").select("role").eq("user_id", newcomer.id).maybeSingle()).data?.role ?? null

  // Team page: only a super admin opens it. Staff must already have an account.
  expect((await support.page.goto("/staff/team"))!.status()).toBe(404)
  const bp = boss.page
  await bp.goto("/staff/team")
  await bp.locator("#f-email").fill(`e2e-nobody-${Date.now()}@example.com`)
  await bp.getByRole("button", { name: "Save" }).click()
  await says(bp, /No NeuRafiki account uses that email/)
  for (const r of ["support", "finance"]) {
    await bp.locator("#f-email").fill(newcomer.email)
    await bp.locator("#f-role").selectOption(r)
    await bp.getByRole("button", { name: "Save" }).click()
    await expect.poll(role).toBe(r)
    await says(bp, "Saved.")
  }
  // A super admin can remove someone else, never themselves.
  const staffRow = (email: string) => bp.locator("li", { has: bp.getByText(email, { exact: true }) })
  await expect(staffRow(boss.email)).toHaveCount(1)
  await expect(staffRow(boss.email).getByRole("button", { name: "Remove" })).toHaveCount(0)
  await staffRow(newcomer.email).getByRole("button", { name: "Remove" }).click()
  await expect(staffRow(newcomer.email)).toHaveCount(0)
  expect(await role()).toBeNull()
  expect(await actions(boss.id)).toEqual(expect.arrayContaining(["staff.add", "staff.role_change", "staff.remove"]))

  // Notes and tags: support only.
  const person = await createUser("e2e-noted")
  const other = await createUser("e2e-noted-too")
  const notesUrl = `/staff/users/${person.id}?tab=notes`
  await readOnly.page.goto(notesUrl)
  await expect(readOnly.page.locator("#n-body, #t-new")).toHaveCount(0)
  const sp = support.page
  await sp.goto(notesUrl)
  await sp.locator("#n-body").fill("Called back about a login problem (e2e)")
  await sp.getByRole("button", { name: "Add note" }).click()
  await says(sp, "Note added.")
  await sp.getByRole("button", { name: "Pin", exact: true }).click()
  await says(sp, "Note pinned.")
  await expect(sp.getByText("Pinned ·")).toBeVisible()
  await sp.getByRole("button", { name: "Delete", exact: true }).click()
  await says(sp, "Note deleted.")
  expect((await db().from("account_notes").select("id").eq("user_id", person.id)).data).toEqual([])

  // A link from outside can't put its own words in the panel's status line.
  await sp.goto(`${notesUrl}&msg=Call+0800+e2e+now`)
  await expect(sp.locator("#n-body")).toBeVisible()
  await expect(sp.getByText(/0800/)).toHaveCount(0)
  // Not even when the link is followed from a page of this site: the words aren't signed by the server.
  await sp.evaluate((url) => void (window.location.href = url), `${notesUrl}&msg=Call+0800+e2e+now.AAAAAAAAAAAAAAAAAAAAAA`)
  await sp.waitForURL(/msg=Call/)
  await expect(sp.locator("#n-body")).toBeVisible()
  await expect(sp.getByText(/0800/)).toHaveCount(0)
  // Nor on the public sign-in error page.
  await sp.goto("/auth/error?error=Call+0800+e2e+now")
  await expect(sp.getByRole("heading", { name: "Authentication Error" })).toBeVisible()
  await expect(sp.getByText(/0800/)).toHaveCount(0)
  await sp.goto(notesUrl)

  const tags = async (uid: string) => ((await db().from("account_tags").select("tag").eq("user_id", uid)).data ?? []).map((t) => t.tag)
  await sp.locator("#t-new").fill("Not_Allowed!")
  await sp.getByRole("button", { name: "Add", exact: true }).click()
  await says(sp, /Tags are up to 30/)
  await sp.locator("#t-new").fill("VIP")
  await sp.getByRole("button", { name: "Add", exact: true }).click()
  await says(sp, 'Tagged "vip".')
  await sp.getByRole("button", { name: "Remove tag vip" }).click()
  await says(sp, 'Removed "vip".')
  expect(await tags(person.id)).toEqual([])

  // Bulk: a preview with masked emails, then CONFIRM; one log entry for the batch and one per account.
  const bulk = (op: string, value: string) => `/staff/users/bulk?op=${op}&value=${value}&ids=${person.id}&ids=${other.id}`
  await readOnly.page.goto(bulk("tag_add", "e2e-batch"))
  await expect(readOnly.page).toHaveURL(/\/staff\/users$/)
  await sp.goto(bulk("tag_add", "e2e-batch"))
  await says(sp, /for 2 accounts/)
  await expect(sp.getByText(person.email)).toHaveCount(0)
  await sp.locator("#confirm").fill("CONFIRM")
  await sp.getByRole("button", { name: "Run" }).click()
  await says(sp, /2 done, 0 failed/)
  expect([await tags(person.id), await tags(other.id)]).toEqual([["e2e-batch"], ["e2e-batch"]])
  const log = await audit(support.id)
  expect(log.find((r) => r.action === "bulk.run")?.after).toMatchObject({ op: "tag_add", count: 2 })
  expect(log.map((r) => r.action)).toEqual(expect.arrayContaining(["notes.add", "notes.pin", "notes.delete", "users.tag_add", "users.tag_remove"]))
  expect(log.filter((r) => r.action === "users.tag_add" && r.after?.tag === "e2e-batch")).toHaveLength(2)
})

// Refunds are refused before anything is sent to the payment provider. No real refund is ever requested here.
test("refunds: finance only, and refused without REFUND, above the amount paid, or for an unpaid payment", async ({ browser }) => {
  test.setTimeout(240_000)
  const payer = await createUser("e2e-payer")
  const { data: sub } = await db().from("subscriptions").insert({ user_id: payer.id, tier: "premium", status: "pending" }).select("id").single()
  const tx = async (status: string) =>
    (
      await db()
        .from("payment_transactions")
        .insert({ subscription_id: sub!.id, transaction_id: `NEURAFIKI-SUB-e2e-${status}-${Date.now()}`, amount: 4.99, currency: "USD", status })
        .select("id")
        .single()
    ).data!.id as string
  const paid = await tx("successful")
  const unpaid = await tx("pending")

  const support = await staffPage(browser, "support")
  await support.page.goto("/staff/payments?status=successful")
  await expect(support.page.getByRole("heading", { name: "Payments" })).toBeVisible()
  await expect(support.page.locator(`#rc-${paid}`)).toHaveCount(0)
  expect((await support.page.request.get("/api/staff/payments/export")).status()).toBe(404)

  const finance = await staffPage(browser, "finance")
  const fp = finance.page
  await fp.goto("/staff/payments?status=pending")
  await expect(fp.locator(`#rc-${unpaid}`)).toHaveCount(0)
  const tryRefund = async (amount: string, confirm: string, reply: RegExp) => {
    await fp.goto("/staff/payments?status=successful")
    await fp.locator("li", { has: fp.locator(`#rc-${paid}`) }).locator("summary").click()
    await fp.locator(`#amt-${paid}`).fill(amount)
    await fp.locator(`#rc-${paid}`).fill(confirm)
    await fp.locator("li", { has: fp.locator(`#rc-${paid}`) }).getByRole("button", { name: "Refund" }).click()
    await says(fp, reply)
  }
  await tryRefund("", "refund please", /Type REFUND to confirm/)
  await tryRefund("10", "REFUND", /Enter an amount up to 4\.99/)
  // This test payment never went through the provider, so there is nothing to refund there.
  await tryRefund("", "REFUND", /No Flutterwave key or transaction ID/)
  expect((await db().from("payment_transactions").select("refunded_at, refund_amount").eq("id", paid).single()).data).toEqual({ refunded_at: null, refund_amount: null })
  expect(await actions(finance.id)).not.toContain("billing.refund")

  const exported = await fp.request.get("/api/staff/payments/export")
  expect(exported.status()).toBe(200)
  expect(exported.headers()["content-type"]).toContain("text/csv")
})

// Posts are public only while published; the newsletter goes only to people still subscribed.
test("content and newsletter: drafts stay private, publishing is logged, unsubscribed people get nothing", async ({ browser, request }) => {
  test.setTimeout(240_000)
  const support = await staffPage(browser, "support")
  expect((await support.page.goto("/staff/content"))!.status()).toBe(404)
  expect((await support.page.request.post("/api/staff/newsletter/send", { data: { subject: "x", body: "y", mode: "all", confirm: "SEND" } })).status()).toBe(404)
  expect((await support.page.request.get("/api/staff/newsletter/export")).status()).toBe(404)

  const boss = await staffPage(browser, "super_admin")
  const bp = boss.page
  const title = `E2E post ${Date.now()}`
  await bp.goto("/staff/content")
  await bp.locator("#c-title").fill(title)
  await bp.getByRole("button", { name: "Create draft" }).click()
  await bp.waitForURL(/\/staff\/content\/[0-9a-f-]{36}/)
  const { data: item } = await db().from("content_items").select("slug").eq("title", title).single()
  const publicUrl = `/blog/${item!.slug}`
  const publicStatus = async () => (await request.get(publicUrl)).status()

  await bp.getByRole("button", { name: "Publish" }).click()
  await says(bp, "Write something before publishing.")
  await bp.locator("#e-body").fill("A paragraph written by the end-to-end test.")
  await bp.getByRole("button", { name: "Save", exact: true }).click()
  await says(bp, "Saved.")
  expect(await publicStatus()).toBe(404)
  await bp.getByRole("button", { name: "Publish" }).click()
  await says(bp, "Published.")
  const live = await request.get(publicUrl)
  expect(live.status()).toBe(200)
  expect(await live.text()).toContain(title)
  await bp.getByRole("button", { name: "Unpublish" }).click()
  await says(bp, "Moved back to draft.")
  await expect.poll(publicStatus).toBe(404)
  expect(await actions(boss.id)).toEqual(expect.arrayContaining(["content.create", "content.update", "content.publish", "content.unpublish"]))

  // Newsletter.
  const stamp = Date.now()
  const active = `e2e-news-on-${stamp}@example.com`
  const gone = `e2e-news-off-${stamp}@example.com`
  const consent = { consent_text: "Send me the NeuRafiki newsletter (e2e).", consent_source: "account" }
  expect(
    (await db().from("newsletter_subscribers").insert([{ email: active, ...consent }, { email: gone, ...consent, unsubscribed_at: new Date().toISOString() }])).error,
  ).toBeNull()
  const subject = `E2E newsletter ${stamp}`
  const send = (data: Record<string, string>) => bp.request.post("/api/staff/newsletter/send", { data: { subject, body: "Hello from the test.", ...data } })
  expect((await send({ mode: "all" })).status()).toBe(400)
  expect(await emailSubjects(active)).not.toContain(subject)
  const sent = await send({ mode: "all", confirm: "SEND" })
  expect(sent.status()).toBe(200)
  await expect.poll(() => emailSubjects(active)).toContain(subject)
  expect(await emailSubjects(gone)).not.toContain(subject)
  expect((await db().from("newsletter_issues").select("sent_by").eq("subject", subject)).data).toEqual([{ sent_by: boss.email }])

  // The export keeps unsubscribed people too: it is the proof of consent.
  const csv = await (await bp.request.get("/api/staff/newsletter/export")).text()
  expect(csv).toContain(active)
  expect(csv).toContain(gone)
  expect(await actions(boss.id)).toEqual(expect.arrayContaining(["newsletter.send", "newsletter.export"]))
})

// Only a named reviewer can open the page, and only "Approve" makes a translation visible to people.
test("translation review: named reviewers only; Approve marks a question reviewed, Save as draft does not", async ({ browser, page }) => {
  test.setTimeout(180_000)
  // The reviewer list is a setting (TRANSLATION_REVIEWER_EMAILS in .github/workflows/e2e.yml), so this email is fixed.
  const email = "e2e-translation-reviewer@example.com"
  await db().auth.admin.createUser({ email, password: TEST_PASSWORD, email_confirm: true }) // already there on a retry: fine

  const outsider = await createUser("e2e-not-a-reviewer")
  await logIn(page, outsider.email)
  expect((await page.goto("/translations"))!.status()).toBe(404)

  const rp = await (await browser.newContext()).newPage()
  await logIn(rp, email)
  await rp.goto("/translations?lang=fr&status=draft")
  const box = rp.locator("textarea").first()
  const questionId = (await box.getAttribute("id"))!.slice(2)
  const stored = () => db().from("question_translations").select("*").eq("question_id", questionId).eq("lang", "fr").single()
  const row = async () => {
    const { data } = await stored()
    return { status: data?.status, reviewed_by: data?.reviewed_by, source: data?.source }
  }
  const item = () => rp.locator("li", { has: rp.locator(`#t-${questionId}`) })
  const original = (await stored()).data!
  expect(await row()).toEqual({ status: "draft", reviewed_by: null, source: "machine" })
  try {
    // Approving a machine draft unchanged keeps it marked as a machine translation.
    await item().getByRole("button", { name: "Approve" }).click()
    await expect.poll(row).toEqual({ status: "reviewed", reviewed_by: email, source: "machine" })

    // Editing it and saving as a draft takes it out of what people see.
    await rp.goto("/translations?lang=fr&status=reviewed")
    await rp.locator(`#t-${questionId}`).fill("Texte français saisi par le test")
    await item().getByRole("button", { name: "Save as draft" }).click()
    await expect.poll(row).toEqual({ status: "draft", reviewed_by: null, source: "human" })
  } finally {
    // Put the borrowed row back exactly as it was.
    await db().from("question_translations").update(original).eq("question_id", questionId).eq("lang", "fr")
  }
})
