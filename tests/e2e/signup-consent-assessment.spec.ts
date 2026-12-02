import { test, expect } from "@playwright/test"
import { signUp, logIn, uniqueEmail } from "./helpers"

// Full happy-path flow: sign up (with the required account-terms consent),
// create a profile, start an assessment (with the required per-profile
// assessment_data consent), answer every question, and land on the results
// page. This requires a live Supabase project with the question bank seeded
// (scripts/013-014) and email confirmation disabled -- see
// playwright.config.ts for the full list of prerequisites.
test("sign up with consent, complete an assessment, and see results", async ({ page }) => {
  test.setTimeout(300_000) // one area can be 60 questions
  const email = uniqueEmail("e2e-signup")

  await signUp(page, email)
  await expect(page).toHaveURL(/sign-up-success/)

  await logIn(page, email)
  await expect(page).toHaveURL(/dashboard/)

  // Create a profile to assess (self, adult, so no child-consent branch).
  await page.goto("/dashboard/profiles/new")
  await page.getByLabel("Full Name *").fill("Self Profile")
  await page.getByLabel("Age", { exact: true }).fill("30")
  await page.getByRole("button", { name: /Create Profile/ }).click()
  await expect(page).toHaveURL(/dashboard\/profiles$/)

  await page.goto("/assessment/start")
  await page.getByLabel(/Who are you assessing/).click()
  await page.getByRole("option", { name: /Self Profile/ }).click()

  await page.getByLabel(/Who is answering the questions/).click()
  await page.getByRole("option", { name: /self-report/ }).click()

  // Select at least one domain.
  const firstDomainCheckbox = page.locator('button[role="checkbox"]').first()
  await firstDomainCheckbox.check()

  // Consent step defaults to "Myself" for an adult profile -- no child
  // checkbox should be required, so the Start button should already be
  // enabled once the fields above are filled in.
  await page.getByRole("button", { name: /Begin screening/ }).click()
  await expect(page).toHaveURL(/\/assessment\/.+\/questions/)

  // Answer every question by always picking the first available option,
  // until we land on the results page.
  while (true) {
    const onResults = await page
      .waitForURL(/\/assessment\/.+\/results/, { timeout: 1_000 })
      .then(() => true)
      .catch(() => false)
    if (onResults) break

    // Each area starts with an introduction; the last question leads to a review page.
    const step = page.getByRole("button", { name: /^(Begin this area|Submit answers)$/ })
    if (await step.isVisible().catch(() => false)) {
      await step.click()
      continue
    }
    await page.locator('button[role="radio"]').first().click()
    await page.getByRole("button", { name: /^(Next|Review answers)$/ }).click()
  }

  await expect(page.getByRole("heading", { name: "Assessment Results" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Screening results" })).toBeVisible()
})
