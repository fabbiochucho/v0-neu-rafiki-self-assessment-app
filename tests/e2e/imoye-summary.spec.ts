import { randomUUID } from "node:crypto"
import { test, expect } from "@playwright/test"
import { createUser, db, logIn } from "./helpers"

// The IMOYE summary on the Connections page, against a stand-in for ANDA on this machine
// (tests/e2e/fake-anda.mjs). Not covered: the real ANDA and its own checks on the request.
const FAKE = "http://127.0.0.1:4012"
type Claims = { scope: string; requesting_user_id: string; target_remote_user_id: string }
const callsFor = async (remote: string) =>
  ((await (await fetch(`${FAKE}/e2e/state`)).json()) as { calls: Claims[] }).calls.filter((c) => c.target_remote_user_id === remote)

test("ÌMÒYE summary: nothing is asked of ANDA until it is switched on; the agreement is dated and can be withdrawn", async ({ page }) => {
  test.setTimeout(120_000)
  const user = await createUser("e2e-imoye")
  const remote = randomUUID()
  const linked = await db()
    .from("linked_accounts")
    .insert({ local_user_id: user.id, remote_app: "alliance", remote_user_id: remote, remote_email: `anda-${user.email}`, scopes: ["assessment_sync"], consent_version: "1.0" })
  expect(linked.error).toBeNull()
  const agreements = async () =>
    (await db().from("consents").select("granted_at, revoked_at").eq("user_id", user.id).eq("consent_type", "imoye_summary").order("granted_at")).data!
  const summary = page.getByText("Counts to 20")

  // Linked for screening sharing only: the section explains, shows nothing, and ANDA is not asked.
  await logIn(page, user.email)
  await page.goto("/dashboard/connections")
  await expect(page.getByRole("heading", { name: "Daily learning (ÌMÒYE)" })).toBeVisible()
  await expect(summary).toHaveCount(0)
  expect(await callsFor(remote)).toEqual([])
  expect(await agreements()).toEqual([])

  // Switched on: the summary shows, trimmed to the known fields, and the agreement has a date.
  const before = Date.now()
  await page.getByRole("button", { name: "Show my ÌMÒYE summary here" }).click()
  await expect(summary).toBeVisible()
  await expect(page.getByText("E2E Learner")).toBeVisible()
  await expect(page.getByText("3 daily reports in the last 30 days, the latest on 3 Dec 2026.")).toBeVisible()
  await expect(page.getByText(/2 present, 1 late, 0 left\s+early, 0 absent/)).toBeVisible()
  await expect(page.getByText("must not come through")).toHaveCount(0)
  const asked = await callsFor(remote)
  expect(asked.length).toBeGreaterThan(0)
  expect(asked[0]).toMatchObject({ scope: "imoye_summary", requesting_user_id: user.id })
  const on = await agreements()
  expect(on).toHaveLength(1)
  expect(on[0].revoked_at).toBeNull()
  expect(Math.abs(new Date(on[0].granted_at).getTime() - before)).toBeLessThan(120_000)

  // Switched off: the summary goes, the row is kept and marked withdrawn, and ANDA is not asked again.
  await page.getByRole("button", { name: "Stop showing my ÌMÒYE summary" }).click()
  await expect(page.getByRole("button", { name: "Show my ÌMÒYE summary here" })).toBeVisible()
  await expect(summary).toHaveCount(0)
  const off = await agreements()
  expect(off).toHaveLength(1)
  expect(off[0].revoked_at).not.toBeNull()
  const askedSoFar = (await callsFor(remote)).length
  await page.reload()
  await expect(summary).toHaveCount(0)
  expect((await callsFor(remote)).length).toBe(askedSoFar)

  // Switched on again, then ANDA disconnected: that withdraws the agreement too.
  await page.getByRole("button", { name: "Show my ÌMÒYE summary here" }).click()
  await expect(summary).toBeVisible()
  await page.getByRole("button", { name: "Revoke" }).click()
  await expect(page.getByRole("heading", { name: "Daily learning (ÌMÒYE)" })).toHaveCount(0)
  const end = await agreements()
  expect(end).toHaveLength(2)
  expect(end.every((a) => a.revoked_at !== null)).toBe(true)
})
