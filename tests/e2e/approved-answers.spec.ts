import { test, expect, type Browser, type Page } from "@playwright/test"
import { createUser, db, logIn, totp } from "./helpers"

/** A staff member signed in to the staff panel with 2FA, in their own browser. */
async function staffPage(browser: Browser, role: "super_admin" | "clinical_reviewer") {
  const user = await createUser(`e2e-${role.replace("_", "-")}`)
  expect((await db().from("staff_members").insert({ user_id: user.id, email: user.email, role, added_by: "e2e" })).error).toBeNull()
  const page = await (await browser.newContext()).newPage()
  await logIn(page, user.email)
  await page.goto("/staff")
  await expect(page).toHaveURL(/\/staff\/verify/)
  await page.getByLabel("6-digit code").fill(totp(await page.locator("code").first().innerText()))
  await page.getByRole("button", { name: "Continue" }).click()
  await expect(page.getByRole("heading", { name: "Staff dashboard" })).toBeVisible()
  return { ...user, page }
}

// Approved answers: the AI may answer only from a source a second person approved.
// The AI provider is tests/e2e/fake-ai.mjs, so this checks NeuRafiki's rules, not a model.
test("approved answers: only from a source a second person approved; unsupported replies are never shown", async ({ browser, page, request }) => {
  test.setTimeout(300_000)
  const word = `zorb${Date.now()}` // a made-up word, so only this test's source can match
  const lastSent = async () => JSON.stringify(await (await request.get("http://127.0.0.1:4010/last")).json())

  // Ask is off for everyone until staff switch it on; here, for this one person.
  const user = await createUser("e2e-asker")
  expect(
    (await db().from("feature_targets").insert({ feature_key: "ai.ask", scope: "user", scope_value: user.id, enabled: true, updated_by: "e2e" })).error,
  ).toBeNull()
  await logIn(page, user.email)
  // ponytail: the app caches a switch for 30 seconds per server, so wait for the new rule to be seen.
  await expect.poll(async () => (await page.goto("/ask"), await page.locator("#ask-q").count()), { timeout: 45_000 }).toBe(1)

  const reply = page.locator("section[aria-live]")
  const ask = async (question: string) => {
    await page.waitForTimeout(3500) // one question every 3 seconds
    await page.goto("/ask")
    await page.locator("#ask-q").fill(question)
    await page.getByRole("button", { name: "Ask", exact: true }).click()
    await expect(reply).toBeVisible()
  }
  const noAnswer = /I don.t have an approved answer to that yet/

  // Staff A adds a draft. A licence that forbids commercial use is refused.
  const a = await staffPage(browser, "super_admin")
  const fill = async (licence: string) => {
    await a.page.goto("/staff/knowledge")
    await a.page.locator("#k-key").fill(`e2e-${word}`)
    await a.page.locator("#k-title").fill("E2E sleep guidance")
    await a.page.locator("#k-publisher").fill("E2E Agency")
    await a.page.locator("#k-licence").fill(licence)
    await a.page
      .locator("#k-body")
      .fill(`# ${word} guidance\n\n${word} guidance: a regular bedtime helps children. ${word} guidance is for families.\n\nMarkers: e2e-nocite e2e-unsure ${word}.`)
    await a.page.getByRole("button", { name: "Save draft" }).click()
  }
  await fill("CC BY-NC 4.0")
  await expect(a.page.getByText(/Non-commercial licences can.t be used/)).toBeVisible()
  await fill("Public domain")
  await a.page.waitForURL(/\/staff\/knowledge\/[0-9a-f-]{36}/)
  const sourceUrl = new URL(a.page.url()).pathname
  const sourceId = sourceUrl.split("/").pop()!
  await expect(a.page.getByText(/1 passages/)).toBeVisible()

  // The person who added a source can't approve it, and a draft is never used for an answer.
  await expect(a.page.getByRole("button", { name: "Approve for the AI" })).toHaveCount(0)
  await ask(`${word} guidance`)
  await expect(reply).toContainText(noAnswer)
  expect(await lastSent()).not.toContain(word)

  // Staff B reads it and approves, with a note. After that the text can't be changed, even with the service role.
  const b = await staffPage(browser, "super_admin")
  await b.page.goto(sourceUrl)
  await b.page.locator("#a-note").fill("Read in full; e2e")
  await b.page.getByRole("button", { name: "Approve for the AI" }).click()
  await expect(b.page.getByText(/Approved \(editorial\)\. The AI can now answer/)).toBeVisible()
  expect((await db().from("kb_sources").update({ body: "A different text, changed after approval." }).eq("id", sourceId)).error).not.toBeNull()

  // Now the answer comes from the source: cited, labelled as not clinically reviewed, with the diagnosis pointer.
  await ask(`${word} guidance`)
  await expect(reply).toContainText("E2E approved answer [1].")
  await expect(reply).toContainText("This isn't a diagnosis")
  await expect(reply).toContainText("Not yet reviewed by a clinician")
  await expect(reply).toContainText("E2E sleep guidance (E2E Agency)")
  // The provider got the passage and the question, and nothing about the account.
  const sent = await lastSent()
  expect(sent).toContain("a regular bedtime helps children")
  expect(sent).not.toContain(user.email)
  expect(sent).not.toContain(user.id)

  // An answer that doesn't cite the source, or that the model isn't sure of, is never shown.
  await ask(`${word} guidance e2e-nocite`)
  await expect(reply).toContainText(noAnswer)
  await expect(reply).not.toContainText("E2E uncited answer")
  await ask(`${word} guidance e2e-unsure`)
  await expect(reply).toContainText(noAnswer)
  await expect(reply).not.toContainText("E2E approved answer")

  // A question about medicine goes to a professional without asking the model at all.
  await ask(`What dose of ${word} guidance?`)
  await expect(reply).toContainText(noAnswer)
  expect(await lastSent()).not.toContain("What dose of")

  // Only a clinical reviewer can give clinical review; then the "not yet reviewed" label goes.
  await b.page.goto(sourceUrl)
  await expect(b.page.getByRole("button", { name: "Mark clinically reviewed" })).toHaveCount(0)
  const c = await staffPage(browser, "clinical_reviewer")
  await c.page.goto(sourceUrl)
  await c.page.locator("#c-note").fill("Clinically accurate; e2e")
  await c.page.getByRole("button", { name: "Mark clinically reviewed" }).click()
  await expect(c.page.getByText(/Clinically reviewed\. Answers from this source/)).toBeVisible()
  await ask(`${word} guidance`)
  await expect(reply).toContainText("E2E approved answer [1].")
  await expect(reply).not.toContainText("Not yet reviewed by a clinician")

  // A retired source is no longer used.
  await a.page.goto(sourceUrl)
  await a.page.getByRole("button", { name: "Retire" }).click()
  await expect(a.page.getByText("Retired. The AI no longer uses it.")).toBeVisible()
  await ask(`${word} guidance`)
  await expect(reply).toContainText(noAnswer)

  // Each step is in the audit log under the person who did it.
  const actions = async (id: string) => ((await db().from("admin_audit_log").select("action").eq("actor_id", id)).data ?? []).map((r) => r.action)
  expect(await actions(a.id)).toEqual(expect.arrayContaining(["knowledge.create", "knowledge.retire"]))
  expect(await actions(b.id)).toContain("knowledge.approve")
  expect(await actions(c.id)).toContain("knowledge.clinical_review")
})
