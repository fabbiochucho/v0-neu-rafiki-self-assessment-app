import { test, expect, type Page } from "@playwright/test"
import { createUser, db, logIn, seedScreening, staffPage } from "./helpers"

// Signed-in pages can't be opened outside CI (they need the database), so these tests picture each
// one at desktop and phone width for a person to look at (CI keeps them as "signed-in-pictures"),
// and fail if a page scrolls sideways on a phone.
// ponytail: sideways scrolling is the only fault it can see by itself; the rest is for a person's eye.
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }

/** Pictures each path at both sizes; returns the pages that scroll sideways on a phone. */
async function picture(page: Page, paths: string[]) {
  const sideways: string[] = []
  for (const path of paths) {
    const name = path.replace(/[0-9a-f-]{36}/, "id").replace(/\W+/g, "_")
    for (const [size, viewport] of Object.entries(SIZES)) {
      await page.setViewportSize(viewport)
      await page.goto(path, { waitUntil: "networkidle" })
      await page.screenshot({ path: `signed-in-pictures/${name}-${size}.jpg`, fullPage: true, type: "jpeg", quality: 60 })
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      if (size === "phone" && over > 1) sideways.push(`${path} by ${over}px`)
    }
  }
  return sideways
}

test("signed-in pages: pictures, and nothing scrolls sideways on a phone", async ({ page }) => {
  test.setTimeout(240_000)
  const user = await createUser("e2e-pictures")
  const { assessmentId, profileId } = await seedScreening(user.id, "high")
  // The person also runs an organisation, so the organisation pages show their real content.
  const { data: org, error } = await db().from("organizations").insert({ name: "E2E Pictures School", admin_user_id: user.id, org_type: "school" }).select("id").single()
  expect(error).toBeNull()
  expect((await db().from("organization_members").insert({ organization_id: org!.id, user_id: user.id, role: "admin" })).error).toBeNull()
  await logIn(page, user.email)

  expect(
    await picture(page, [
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
      "/admin",
      "/admin/enrollment",
      "/admin/reports",
    ]),
  ).toEqual([])
})

test("staff pages: pictures, and nothing scrolls sideways on a phone", async ({ browser }) => {
  test.setTimeout(240_000)
  const { page } = await staffPage(browser, "super_admin")
  const person = await createUser("e2e-pictured")
  await seedScreening(person.id, "moderate")
  expect(
    await picture(page, [
      "/staff",
      "/staff/users",
      "/staff/payments",
      "/staff/content",
      "/staff/knowledge",
      "/staff/questions",
      "/staff/newsletter",
      "/staff/features",
      "/staff/health",
      "/staff/team",
      "/staff/audit",
      `/staff/users/${person.id}`,
      `/staff/users/${person.id}/view`,
      "/staff/users/bulk",
    ]),
  ).toEqual([])
})
