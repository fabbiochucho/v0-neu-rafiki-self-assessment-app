import { test, expect, type Locator, type Page } from "@playwright/test"
import { TEST_PASSWORD, createUser } from "./helpers"

// The accessibility page promises that every task can be done with a keyboard, with a visible
// focus outline. This does the main task (sign in, add a person, finish a screening) without
// the mouse: only Tab, Enter, Space, arrow keys and typing.
// ponytail: one browser, one path. It does not replace a person's pass with a screen reader.

/** Press Tab until this control has focus, and check the focus can be seen. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible()
  for (let i = 0; i < 200; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      await expect
        .poll(() => target.evaluate((el) => {
          const s = getComputedStyle(el)
          return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none"
        }), { message: `visible focus on ${target}` })
        .toBe(true)
      return
    }
    await page.keyboard.press("Tab")
  }
  throw new Error(`The keyboard could not reach ${target}`)
}

/** Open a drop-down with the keyboard and choose the option with this name. */
async function choose(page: Page, trigger: Locator, option: RegExp) {
  await tabTo(page, trigger)
  await page.keyboard.press("Enter")
  await expect(page.getByRole("listbox")).toBeVisible()
  for (let i = 0; i < 30; i++) {
    if (option.test(await page.evaluate(() => document.activeElement?.textContent ?? ""))) {
      await page.keyboard.press("Enter")
      await expect(page.getByRole("listbox")).toHaveCount(0)
      return
    }
    await page.keyboard.press("ArrowDown")
  }
  throw new Error(`The keyboard could not choose ${option}`)
}

test("keyboard only: skip link, sign in, add a person, finish a screening", async ({ page }) => {
  test.setTimeout(420_000) // one area can be 60 questions
  const user = await createUser("e2e-keyboard")

  // The first Tab on a page reaches the skip button, and it moves focus to the page's heading.
  await page.goto("/auth/login")
  await page.keyboard.press("Tab")
  await expect(page.getByRole("button", { name: "Skip to main content" })).toBeFocused()
  // The page may still be loading its scripts on the first press.
  await expect(async () => {
    await page.keyboard.press("Enter")
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("H1")
  }).toPass({ timeout: 15_000 })

  await tabTo(page, page.getByLabel("Email"))
  await page.keyboard.type(user.email)
  await tabTo(page, page.getByLabel("Password"))
  await page.keyboard.type(TEST_PASSWORD)
  await page.keyboard.press("Enter")
  await page.waitForURL(/dashboard/)

  await page.goto("/dashboard/profiles/new")
  await tabTo(page, page.getByLabel("Full Name *"))
  await page.keyboard.type("Keyboard Person")
  await tabTo(page, page.getByLabel("Age", { exact: true }))
  await page.keyboard.type("30")
  await tabTo(page, page.getByRole("button", { name: /Create Profile/ }))
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/dashboard\/profiles$/)

  await page.goto("/assessment/start")
  await choose(page, page.getByLabel(/Who are you assessing/), /Keyboard Person/)
  await choose(page, page.getByLabel(/Who is answering the questions/), /self-report/)
  await tabTo(page, page.locator('button[role="checkbox"]').first())
  await page.keyboard.press("Space")
  await tabTo(page, page.getByRole("button", { name: /Begin screening/ }))
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/assessment\/.+\/questions/)

  while (true) {
    const onResults = await page.waitForURL(/\/assessment\/.+\/results/, { timeout: 1_000 }).then(() => true).catch(() => false)
    if (onResults) break
    const step = page.getByRole("button", { name: /^(Begin this area|Submit answers)$/ })
    if (await step.isVisible().catch(() => false)) {
      await tabTo(page, step)
      await page.keyboard.press("Enter")
      continue
    }
    const before = await page.getByRole("heading").allInnerTexts()
    await tabTo(page, page.locator('button[role="radio"]').first())
    await page.keyboard.press("Space")
    await tabTo(page, page.getByRole("button", { name: /^(Next|Review answers)$/ }))
    await page.keyboard.press("Enter")
    // Wait for the next question (or the review page) before going round again.
    await expect.poll(async () => (await page.getByRole("heading").allInnerTexts()).join("|") !== before.join("|") || !(await page.locator('button[role="radio"]').first().isVisible().catch(() => false))).toBe(true).catch(() => {})
  }
  await expect(page.getByRole("heading", { name: "Screening results" })).toBeVisible()
})
