import { createHash } from "node:crypto"
import { test, expect } from "@playwright/test"
import { createUser, db, logIn, seedScreening } from "./helpers"

// The AI provider is replaced by tests/e2e/fake-ai.mjs, so this checks what NeuRafiki does
// around the model (sign-in, limits, the crisis and diagnosis safety nets), not the model.
test("AI companion: consent first, then pacing, crisis reply and the no-diagnosis check", async ({ page, request }) => {
  const ask = (text: string, extra: object = {}) =>
    page.request.post("/api/companion", { data: { mode: "before", messages: [{ role: "user", content: text }], ...extra } })

  expect((await request.post("/api/companion", { data: { mode: "before", messages: [{ role: "user", content: "hi" }] } })).status()).toBe(401)

  const user = await createUser("e2e-companion")
  await logIn(page, user.email)
  const lastSent = async () => JSON.stringify(await (await request.get("http://127.0.0.1:4010/last")).json())
  const consents = async () =>
    (await db().from("consents").select("revoked_at").eq("user_id", user.id).eq("consent_type", "ai_companion")).data ?? []

  // Before agreeing: nothing reaches the provider. A crisis message still gets the helpline reply.
  const marker = `e2e-unconsented-${Date.now()}`
  const refused = await ask(marker)
  expect(refused.status()).toBe(403)
  expect(await lastSent()).not.toContain(marker)
  expect((await (await ask("I want to die")).json()).crisis).toBe(true)

  // The companion shows what will be sent and to whom, and opens only after "I agree".
  // (The start page shows the companion once the account has someone to screen.)
  const { assessmentId } = await seedScreening(user.id, "high") // 80 of 100, 80%
  await page.goto("/assessment/start")
  await page.getByRole("button", { name: "Ask the companion" }).click()
  await expect(page.getByRole("heading", { name: "Before you use the companion" })).toBeVisible()
  await expect(page.getByText(/What you type is sent to/)).toBeVisible()
  await expect(page.getByLabel("Your question for the companion")).toHaveCount(0)
  expect(await consents()).toHaveLength(0)
  await page.getByRole("button", { name: "I agree" }).click()
  await expect(page.getByLabel("Your question for the companion")).toBeVisible()
  await expect(page.getByText(/You.re chatting with an AI, not a person/)).toBeVisible()
  expect(await consents()).toHaveLength(1)

  const first = await ask("What is a screening?")
  expect(first.status()).toBe(200)
  expect((await first.json()).reply).toBe("E2E fake reply: screening is not diagnosis.")
  // Only the question and the fixed instructions went to the provider: nothing about the account.
  const sent = await lastSent()
  expect(sent).toContain("What is a screening?")
  expect(sent).not.toContain(user.email)
  expect(sent).not.toContain(user.id)

  // A second message straight away is paced.
  expect((await ask("And then?")).status()).toBe(429)

  // A crisis message gets the fixed helpline reply, at once, without asking the model.
  const crisis = await (await ask("I want to die")).json()
  expect(crisis.crisis).toBe(true)
  expect(crisis.reply).toContain("findahelpline.com")

  // If the model answers with a diagnosis, the person never sees it.
  await page.waitForTimeout(3500)
  const diagnosis = await (await ask("e2e-diagnose do I have it?")).json()
  expect(diagnosis.reply).not.toContain("You have ADHD")
  expect(diagnosis.reply).toContain("does not establish a diagnosis")

  // Results of a screening that isn't yours can't be brought into the conversation.
  const other = await ask("Explain my results", { mode: "after", assessment_id: "00000000-0000-4000-8000-000000000000" })
  expect(other.status()).toBe(404)

  // Your own results: the provider is told the level and never the score or percentage.
  await page.waitForTimeout(3500)
  const mine = await ask("Explain my results", { mode: "after", assessment_id: assessmentId })
  expect(mine.status()).toBe(200)
  const context = await lastSent()
  expect(context).toContain("ADHD: high indication")
  expect(context).not.toMatch(/\b80\b|%/)

  // Withdrawing on the Account page closes the companion again; the record is kept.
  await page.goto("/account")
  await page.getByRole("button", { name: "Withdraw consent" }).click()
  await expect(page.getByText("You haven't agreed to use the AI companion")).toBeVisible()
  await page.waitForTimeout(3500)
  expect((await ask("Am I still in?")).status()).toBe(403)
  expect((await consents()).map((c) => !!c.revoked_at)).toEqual([true])
})

// Telegram's servers aren't called (no bot token in tests), so this checks the webhook's own
// rules: only Telegram may call it, and a chat is linked only with a one-time code.
test("Telegram webhook: secret required; a chat links with a one-time code and unlinks with /stop", async ({ request }) => {
  const user = await createUser("e2e-telegram")
  const chat = String(Date.now())
  const send = (text: string, opts: { secret?: string | null; chatId?: string; type?: string } = {}) =>
    request.post("/api/telegram/webhook", {
      headers: opts.secret === null ? {} : { "x-telegram-bot-api-secret-token": opts.secret ?? process.env.TELEGRAM_WEBHOOK_SECRET ?? "" },
      data: { message: { chat: { id: opts.chatId ?? chat, type: opts.type ?? "private" }, text, from: { language_code: "en" } } },
    })
  const linkedTo = async (chatId: string) => (await db().from("telegram_links").select("user_id").eq("chat_id", chatId).maybeSingle()).data?.user_id ?? null
  const newCode = async () => {
    const code = `E2E${Math.random().toString(36).slice(2, 8).toUpperCase()}`
    const { error } = await db()
      .from("telegram_link_codes")
      .insert({ code_hash: createHash("sha256").update(code).digest("hex"), user_id: user.id, expires_at: new Date(Date.now() + 600_000).toISOString() })
    expect(error).toBeNull()
    return code
  }

  const code = await newCode()
  expect((await send(`/link ${code}`, { secret: null })).status()).toBe(403)
  expect((await send(`/link ${code}`, { secret: "wrong" })).status()).toBe(403)
  expect(await linkedTo(chat)).toBeNull()

  // A group chat is ignored: an answer there would show one person's question to everyone.
  expect((await send(`/link ${code}`, { type: "group" })).status()).toBe(200)
  expect(await linkedTo(chat)).toBeNull()

  // The right secret and a valid code link the chat. The code works once.
  expect((await send(`/link ${code}`)).status()).toBe(200)
  expect(await linkedTo(chat)).toBe(user.id)
  await send(`/link ${code}`, { chatId: `${chat}9` })
  expect(await linkedTo(`${chat}9`)).toBeNull()

  // A wrong code links nothing; /stop unlinks.
  await send("/link NOTACODE", { chatId: `${chat}8` })
  expect(await linkedTo(`${chat}8`)).toBeNull()
  await send("/stop")
  expect(await linkedTo(chat)).toBeNull()
})
