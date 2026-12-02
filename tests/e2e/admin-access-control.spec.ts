import { test, expect } from "@playwright/test"
import { signUp, logIn, uniqueEmail } from "./helpers"

// Negative test: a freshly-signed-up, authenticated user who is not an
// 'admin' in any organization_members row must be blocked from /admin.
// Before this pass, app/admin/layout.tsx had no auth/role check at all.
test("a signed-in person who runs no organisation gets no admin panel on /admin", async ({ page }) => {
  const email = uniqueEmail("e2e-nonadmin")

  await signUp(page, email)
  await logIn(page, email)
  await expect(page).toHaveURL(/dashboard/)

  await page.goto("/admin")

  // app/admin/layout.tsx shows an explanation instead of the panel.
  await expect(page.getByText(/You don.t administer an organisation/)).toBeVisible()
  await expect(page.getByText("NeuRafiki Admin")).toHaveCount(0)

  // Same for a page inside the panel.
  await page.goto("/admin/reports")
  await expect(page.getByText(/You don.t administer an organisation/)).toBeVisible()
  await expect(page.getByText("NeuRafiki Admin")).toHaveCount(0)
})
