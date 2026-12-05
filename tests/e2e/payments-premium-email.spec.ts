import { test, expect } from "@playwright/test"
import { createUser, cronAuth, db, emailSubjects, logIn, seedProfile } from "./helpers"

const HASH = process.env.FLUTTERWAVE_SECRET_HASH ?? ""

// Payments without Flutterwave itself: the test writes the same two rows /initialize writes
// (a pending subscription and a pending payment), then plays Flutterwave's confirmation call.
test("a confirmed payment unlocks Premium for one month; a due reminder is emailed", async ({ page, request }) => {
  test.setTimeout(120_000)
  const user = await createUser("e2e-pay")
  await logIn(page, user.email)

  // Free plan: follow-ups are locked. Starting a payment needs a signed-in person.
  await page.goto("/dashboard/followups")
  await expect(page.getByRole("heading", { name: "Follow-up reminders is part of Premium" })).toBeVisible()
  expect((await request.post("/api/payments/flutterwave/initialize", { data: { tier: "premium" } })).status()).toBe(401)

  const pending = async () => {
    const { data: sub } = await db().from("subscriptions").insert({ user_id: user.id, tier: "premium", status: "pending" }).select("id").single()
    const ref = `NEURAFIKI-SUB-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const { error } = await db()
      .from("payment_transactions")
      .insert({ subscription_id: sub!.id, transaction_id: ref, amount: 4.99, currency: "USD", status: "pending" })
    expect(error).toBeNull()
    return { ref, subId: sub!.id as string }
  }
  const confirm = (ref: string, amount: number, hash: string | null) =>
    request.post("/api/payments/flutterwave/webhook", {
      headers: hash ? { "verif-hash": hash } : {},
      data: { data: { id: 987654, tx_ref: ref, status: "successful", amount, currency: "USD" } },
    })
  const subStatus = async (id: string) => (await db().from("subscriptions").select("status").eq("id", id).single()).data?.status

  // A confirmation without Flutterwave's secret, or for the wrong amount, pays for nothing.
  const bad = await pending()
  expect((await confirm(bad.ref, 4.99, null)).status()).toBe(401)
  expect((await confirm(bad.ref, 4.99, "not-the-secret")).status()).toBe(401)
  expect(await (await confirm(bad.ref, 0.01, HASH)).json()).toMatchObject({ matched: false })
  expect(await subStatus(bad.subId)).toBe("pending")
  await page.reload()
  await expect(page.getByRole("heading", { name: "Follow-up reminders is part of Premium" })).toBeVisible()

  // The real thing: right secret, right amount.
  const good = await pending()
  expect(await (await confirm(good.ref, 4.99, HASH)).json()).toMatchObject({ matched: true })
  expect(await subStatus(good.subId)).toBe("active")
  await page.reload()
  await expect(page.getByRole("heading", { name: "Follow-Up Assessments" })).toBeVisible()
  await page.goto("/dashboard/subscription")
  await expect(page.getByText(/Paid until .*It doesn't renew automatically/)).toBeVisible()

  // Reminder email for a follow-up that is due today. The job refuses callers without the cron secret.
  const profileId = await seedProfile(user.id, "Reminder Person")
  const today = new Date().toISOString().slice(0, 10)
  expect(
    (
      await db()
        .from("assessment_followup_schedules")
        .insert({ profile_id: profileId, followup_type: "monthly", schedule_start: today, next_scheduled_date: today, status: "active" })
    ).error,
  ).toBeNull()
  expect((await request.get("/api/cron/followup-reminders")).status()).toBe(401)
  expect((await request.get("/api/cron/followup-reminders", { headers: cronAuth })).status()).toBe(200)
  await expect.poll(() => emailSubjects(user.email)).toContain("Your monthly follow-up assessment is due")

  // One payment is one month: once the paid month is over, Premium ends by itself.
  await db().from("subscriptions").update({ renewal_date: new Date(Date.now() - 86_400_000).toISOString() }).eq("id", good.subId)
  await page.goto("/dashboard/followups")
  await expect(page.getByRole("heading", { name: "Follow-up reminders is part of Premium" })).toBeVisible()
})

test("the contact form's message arrives by email", async ({ page }) => {
  const subject = `E2E contact ${Date.now()}`
  await page.goto("/contact")
  await page.locator("#name").fill("Test Sender")
  await page.locator("#email").fill("sender@example.com")
  await page.locator("#subject").fill(subject)
  await page.locator("#message").fill("This is a message from the end-to-end test. Please ignore it.")
  await page.getByRole("button", { name: "Send Message" }).click()
  await expect(page.getByText("Message sent")).toBeVisible()
  await expect.poll(() => emailSubjects(process.env.CONTACT_INBOX_EMAIL ?? "")).toContain(`[NeuRafiki contact] ${subject}`)

  // A script that fills the hidden box is told it worked, and nothing is sent.
  const trapped = `E2E trapped ${Date.now()}`
  const res = await page.request.post("/api/contact", {
    data: { name: "Bot", email: "bot@example.com", subject: trapped, message: "Filled every field it found.", website: "http://spam.example" },
  })
  expect(res.status()).toBe(200)
  // The same script without the box does send, so by the time this arrives the trapped one would have too.
  const after = `E2E after ${Date.now()}`
  await page.request.post("/api/contact", { data: { name: "Real", email: "real@example.com", subject: after, message: "A real message after the trapped one." } })
  await expect.poll(() => emailSubjects(process.env.CONTACT_INBOX_EMAIL ?? "")).toContain(`[NeuRafiki contact] ${after}`)
  expect(await emailSubjects(process.env.CONTACT_INBOX_EMAIL ?? "")).not.toContain(`[NeuRafiki contact] ${trapped}`)
})
