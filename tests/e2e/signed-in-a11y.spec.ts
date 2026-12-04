import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import { createUser, db, logIn, seedScreening } from "./helpers"

// Signed-in pages must have no serious or critical WCAG 2.2 A/AA violations (public pages: a11y.spec.ts).
// ponytail: automated rules only, about a third of WCAG. A keyboard and screen-reader pass is still a person's job.
async function serious(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)
}

test("accessibility: signed-in pages", async ({ page }) => {
  test.setTimeout(240_000)
  const user = await createUser("e2e-a11y")
  const { assessmentId, profileId } = await seedScreening(user.id, "high")
  expect(
    (await db().from("feature_targets").insert({ feature_key: "ai.ask", scope: "user", scope_value: user.id, enabled: true, updated_by: "e2e" })).error,
  ).toBeNull()
  await logIn(page, user.email)

  const found: Record<string, string[]> = {}
  const check = async (name: string) => {
    const v = await serious(page)
    if (v.length) found[name] = v
  }
  for (const path of [
    "/dashboard",
    "/dashboard/profiles",
    "/dashboard/profiles/new",
    `/dashboard/profiles/${profileId}/edit`,
    "/dashboard/reports",
    "/dashboard/progress",
    "/dashboard/followups",
    "/dashboard/subscription",
    "/dashboard/connections",
    "/dashboard/appointments",
    `/assessment/${assessmentId}/results`,
    "/account",
    "/ask",
  ]) {
    await page.goto(path, { waitUntil: "networkidle" })
    await check(path)
  }

  // The companion: the consent panel, then the chat.
  await page.goto("/assessment/start", { waitUntil: "networkidle" })
  await check("/assessment/start")
  await page.getByRole("button", { name: "Ask the companion" }).click()
  await expect(page.getByRole("heading", { name: "Before you use the companion" })).toBeVisible()
  await check("companion consent panel")
  await page.getByRole("button", { name: "I agree" }).click()
  await expect(page.getByLabel("Your question for the companion")).toBeVisible()
  await check("companion chat")

  expect(found).toEqual({})
})
