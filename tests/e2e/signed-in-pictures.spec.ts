import { test, expect } from "@playwright/test"
import { createUser, logIn, seedScreening } from "./helpers"

// Signed-in pages can't be opened outside CI (they need the database), so this test pictures each
// one at desktop and phone width for a person to look at (CI keeps them as "signed-in-pictures"),
// and fails if a page scrolls sideways on a phone.
// ponytail: sideways scrolling is the only fault it can see by itself; the rest is for a person's eye.
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }

test("signed-in pages: pictures, and nothing scrolls sideways on a phone", async ({ page }) => {
  test.setTimeout(240_000)
  const user = await createUser("e2e-pictures")
  const { assessmentId, profileId } = await seedScreening(user.id, "high")
  await logIn(page, user.email)

  const sideways: string[] = []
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
    "/assessment/start",
    "/account",
    "/check-in",
  ]) {
    const name = path.replace(/[0-9a-f-]{36}/, "id").replace(/\W+/g, "_")
    for (const [size, viewport] of Object.entries(SIZES)) {
      await page.setViewportSize(viewport)
      await page.goto(path, { waitUntil: "networkidle" })
      await page.screenshot({ path: `signed-in-pictures/${name}-${size}.jpg`, fullPage: true, type: "jpeg", quality: 60 })
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      if (size === "phone" && over > 1) sideways.push(`${path} by ${over}px`)
    }
  }
  expect(sideways).toEqual([])
})
