import { test, expect } from "@playwright/test"
import { createClient } from "@supabase/supabase-js"
import { TEST_PASSWORD, createUser, db, emailSubjects, logIn, seedScreening, staffPage } from "./helpers"

// Starting a payment, coming back from the checkout, and a refund, against a stand-in for
// Flutterwave on this machine (tests/e2e/fake-flutterwave.mjs). No money is involved.
// Not covered: Flutterwave's own checkout page and its real replies.
const FAKE = "http://127.0.0.1:4011"
type Sent = { tx_ref: string; amount: number; currency: string; redirect_url: string; customer: { email: string }; meta: Record<string, string> }
const fakeState = async () => (await (await fetch(`${FAKE}/e2e/state`)).json()) as { payments: Sent[]; refunds: { id: string; amount?: number }[] }
const flutterwaveSays = (tx: { id: number; tx_ref: string; amount: number; currency: string; status: string }) =>
  fetch(`${FAKE}/e2e/transactions`, { method: "POST", body: JSON.stringify(tx) })

test("payments through the provider: only a verified, matching payment gives Premium; a refund is recorded", async ({ page, browser }) => {
  test.setTimeout(240_000)
  const user = await createUser("e2e-checkout")
  await seedScreening(user.id, "high")
  await logIn(page, user.email)
  const sub = async (id: string) => (await db().from("subscriptions").select("status, tier").eq("id", id).single()).data
  const tx = async (ref: string) =>
    (await db().from("payment_transactions").select("id, status, refund_amount, refunded_by").eq("transaction_id", ref).single()).data!
  const start = async () => {
    const res = await page.request.post("/api/payments/flutterwave/initialize", { data: { tier: "premium" } })
    expect(res.status()).toBe(201)
    return (await res.json()) as { transactionRef: string; subscriptionId: string; paymentLink: string }
  }
  const comeBack = async (query: string) => {
    await page.goto(`/api/payments/flutterwave/verify?${query}`)
    return new URL(page.url()).search
  }
  const id = Date.now() % 1_000_000_000

  // Starting a payment: the price is the server's, and the provider is told who pays and nothing about health.
  expect((await page.request.post("/api/payments/flutterwave/initialize", { data: { tier: "free" } })).status()).toBe(400)
  const first = await start()
  expect(first.paymentLink).toContain(`/checkout/${first.transactionRef}`)
  const sent = (await fakeState()).payments.find((p) => p.tx_ref === first.transactionRef)!
  expect(sent).toMatchObject({ amount: 4.99, currency: "USD", customer: { email: user.email } })
  expect(sent.redirect_url).toMatch(/\/api\/payments\/flutterwave\/verify$/)
  expect(JSON.stringify(sent)).not.toMatch(/ADHD|risk|score|Seeded Person/i)
  expect(await sub(first.subscriptionId)).toMatchObject({ status: "pending" })

  // Coming back with "successful" in the address is not enough: Flutterwave has no such payment.
  expect(await comeBack(`status=successful&tx_ref=${first.transactionRef}&transaction_id=${id}`)).toContain("error=verification_failed")
  expect(await sub(first.subscriptionId)).toMatchObject({ status: "pending" })

  // A real payment of less than the price is refused and marked failed.
  await flutterwaveSays({ id: id + 1, tx_ref: first.transactionRef, amount: 0.01, currency: "USD", status: "successful" })
  expect(await comeBack(`status=successful&tx_ref=${first.transactionRef}&transaction_id=${id + 1}`)).toContain("error=payment_verification_mismatch")
  expect((await tx(first.transactionRef)).status).toBe("failed")
  expect(await sub(first.subscriptionId)).toMatchObject({ status: "pending" })

  // The page says so in fixed words, and never repeats text from the web address.
  await expect(page.getByRole("alert").filter({ hasText: "We couldn't confirm that payment, so your plan hasn't changed." })).toBeVisible()
  await page.goto("/dashboard/subscription?error=call_0800_e2e_to_fix")
  await expect(page.getByText(/couldn't confirm that payment/)).toBeVisible()
  await expect(page.getByText(/0800/)).toHaveCount(0)

  // A link that only says "success" doesn't make the page claim a payment.
  await page.goto("/dashboard/subscription?success=payment_completed")
  await expect(page.getByText(/Status:/)).toBeVisible()
  await expect(page.getByText("Payment completed successfully")).toHaveCount(0)

  // Someone else's successful payment can't be used for this one.
  const second = await start()
  await flutterwaveSays({ id: id + 2, tx_ref: "NEURAFIKI-SUB-someone-else", amount: 4.99, currency: "USD", status: "successful" })
  expect(await comeBack(`status=successful&tx_ref=${second.transactionRef}&transaction_id=${id + 2}`)).toContain("error=unknown_transaction")
  expect(await sub(second.subscriptionId)).toMatchObject({ status: "pending" })

  // The real thing: verified by Flutterwave and matching what the server recorded.
  await flutterwaveSays({ id: id + 3, tx_ref: second.transactionRef, amount: 4.99, currency: "USD", status: "successful" })
  expect(await comeBack(`status=successful&tx_ref=${second.transactionRef}&transaction_id=${id + 3}`)).toContain("success=payment_completed")
  expect(await sub(second.subscriptionId)).toEqual({ status: "active", tier: "premium" })
  expect((await tx(second.transactionRef)).status).toBe("successful")
  await expect(page.getByText("Payment completed successfully")).toBeVisible()

  // Starting another payment and leaving it unfinished doesn't take away the month already paid for.
  await page.goto("/dashboard/followups")
  await expect(page.getByRole("heading", { name: "Follow-up reminders is part of Premium" })).toHaveCount(0)
  await start()
  await page.goto("/dashboard/followups")
  await expect(page.getByRole("heading", { name: "Follow-up reminders is part of Premium" })).toHaveCount(0)
  await page.goto("/dashboard/subscription")
  await expect(page.getByText(/Status: active/)).toBeVisible()

  // Nobody can give themselves a plan by writing to the database directly.
  const cheat = await createUser("e2e-self-premium")
  const direct = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } })
  expect((await direct.auth.signInWithPassword({ email: cheat.email, password: TEST_PASSWORD })).error).toBeNull()
  expect((await direct.from("subscriptions").insert({ user_id: cheat.id, tier: "premium" })).error).not.toBeNull()
  expect((await direct.from("subscriptions").update({ status: "active" }).eq("user_id", user.id)).error).not.toBeNull()
  expect((await db().from("subscriptions").select("id").eq("user_id", cheat.id)).data).toEqual([])

  // Refund by finance: part of the payment, sent to the provider once, recorded and logged.
  const paid = await tx(second.transactionRef)
  const finance = await staffPage(browser, "finance")
  const fp = finance.page
  await fp.goto("/staff/payments?status=successful")
  const row = fp.locator("li", { has: fp.locator(`#rc-${paid.id}`) })
  await row.locator("summary").click()
  await fp.locator(`#amt-${paid.id}`).fill("2")
  await fp.locator(`#rc-${paid.id}`).fill("REFUND")
  await row.getByRole("button", { name: "Refund" }).click()
  await expect(fp.getByText(/Refund of 2 USD requested from Flutterwave/).first()).toBeVisible()
  expect(await tx(second.transactionRef)).toMatchObject({ refund_amount: 2, refunded_by: finance.email })
  expect((await fakeState()).refunds.filter((r) => r.id === String(id + 3))).toEqual([{ id: String(id + 3), amount: 2 }])
  const { data: log } = await db().from("admin_audit_log").select("after").eq("actor_id", finance.id).eq("action", "billing.refund")
  expect(log).toHaveLength(1)
  expect(log![0].after).toMatchObject({ refund_amount: 2, partial: true, plan_ended: false })
  // A part refund leaves the plan running, and nobody is emailed about a plan ending.
  expect(await sub(second.subscriptionId)).toEqual({ status: "active", tier: "premium" })
  expect(await emailSubjects(user.email)).not.toContain("Your NeuRafiki payment was refunded and Premium has ended")
  // A refunded payment can't be refunded again.
  await fp.goto("/staff/payments?status=successful")
  await expect(fp.locator(`#rc-${paid.id}`)).toHaveCount(0)

  // A full refund ends Premium at once.
  const other = await createUser("e2e-full-refund")
  const op = await (await browser.newContext()).newPage()
  await logIn(op, other.email)
  const res = await op.request.post("/api/payments/flutterwave/initialize", { data: { tier: "premium" } })
  const third = (await res.json()) as { transactionRef: string; subscriptionId: string }
  await flutterwaveSays({ id: id + 4, tx_ref: third.transactionRef, amount: 4.99, currency: "USD", status: "successful" })
  await op.goto(`/api/payments/flutterwave/verify?status=successful&tx_ref=${third.transactionRef}&transaction_id=${id + 4}`)
  await op.goto("/dashboard/followups")
  await expect(op.getByRole("heading", { name: "Follow-up reminders is part of Premium" })).toHaveCount(0)
  const whole = await tx(third.transactionRef)
  await fp.goto("/staff/payments?status=successful")
  const wholeRow = fp.locator("li", { has: fp.locator(`#rc-${whole.id}`) })
  await wholeRow.locator("summary").click()
  await fp.locator(`#rc-${whole.id}`).fill("REFUND")
  await wholeRow.getByRole("button", { name: "Refund" }).click()
  await expect(fp.getByText(/Refund of 4\.99 USD requested from Flutterwave\. Premium has ended for this account\. They have been emailed\./).first()).toBeVisible()
  expect(await sub(third.subscriptionId)).toEqual({ status: "cancelled", tier: "premium" })
  // The person is told by email, and the audit log records that they were.
  await expect.poll(() => emailSubjects(other.email)).toContain("Your NeuRafiki payment was refunded and Premium has ended")
  const { data: fullLog } = await db().from("admin_audit_log").select("after").eq("actor_id", finance.id).eq("action", "billing.refund").eq("target_id", whole.id)
  expect(fullLog![0].after).toMatchObject({ plan_ended: true, person_emailed: true })
  await op.goto("/dashboard/followups")
  await expect(op.getByRole("heading", { name: "Follow-up reminders is part of Premium" })).toBeVisible()
})
