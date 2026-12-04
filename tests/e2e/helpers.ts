import { createHmac } from "node:crypto"
import { createClient } from "@supabase/supabase-js"
import type { Browser, Page } from "@playwright/test"

/** Generates a unique, throwaway email for each test run. */
export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`
}

export const TEST_PASSWORD = "Test-Password-123!"

/**
 * Signs up a brand-new account through the real UI, including checking the
 * required consent checkbox added in this pass -- signup should fail (button
 * stays disabled) if that checkbox isn't checked first.
 */
export async function signUp(page: Page, email: string, password = TEST_PASSWORD) {
  await page.goto("/auth/sign-up")
  await page.getByLabel("Full Name").fill("Test User")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByLabel("Confirm Password").fill(password)
  await page.getByLabel(/agree to the/).check()
  await page.getByRole("button", { name: /Sign Up/ }).click()
  // Wait until the account exists; leaving the page early cancels the request.
  await page.waitForURL(/sign-up-success/)
}

export async function logIn(page: Page, email: string, password = TEST_PASSWORD) {
  await page.goto("/auth/login")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: /Sign In/ }).click()
  await page.waitForURL(/dashboard/)
}

// --- Set-up straight in the test database, for the tests that need more than one account. ---

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""

/**
 * Service-role client for seeding. Only ever a Supabase on this machine: these tests create
 * and change accounts, so they must never be pointed at a real project.
 */
export function db() {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(SUPABASE_URL)) {
    throw new Error("These tests only run against a local Supabase (NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:<port>).")
  }
  return createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY ?? "", { auth: { persistSession: false } })
}

/** A confirmed account that can sign in with TEST_PASSWORD. */
export async function createUser(prefix: string) {
  const email = uniqueEmail(prefix)
  const { data, error } = await db().auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `Test ${prefix}` },
  })
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`)
  return { id: data.user.id, email }
}

// ponytail: untyped rows; the client has no generated database types in this repo.
function must(res: { data: unknown; error: { message: string } | null }, what: string): { id: string } {
  if (res.error || res.data === null) throw new Error(`${what} failed: ${res.error?.message ?? "no row"}`)
  return res.data as { id: string }
}

/** One person to screen, owned by this account. */
export async function seedProfile(userId: string, name = "Seeded Person") {
  return must(await db().from("user_profiles").insert({ user_id: userId, full_name: name, age: 30 }).select("id").single(), "seedProfile").id as string
}

/** A finished ADHD screening with one result at this level. */
export async function seedScreening(userId: string, level: "low" | "moderate" | "high") {
  const profileId = await seedProfile(userId)
  const assessment = must(
    await db()
      .from("assessments")
      .insert({
        profile_id: profileId,
        assessment_type: "baseline",
        domains: ["ADHD"],
        respondent_type: "self",
        status: "completed",
        completed_at: new Date().toISOString(),
      })
      .select("id")
      .single(),
    "seedScreening",
  )
  const pct = { low: 20, moderate: 50, high: 80 }[level]
  must(
    await db()
      .from("assessment_results")
      .insert({ assessment_id: assessment.id, domain_name: "ADHD", total_score: pct, max_possible_score: 100, percentage_score: pct, risk_level: level })
      .select("id")
      .single(),
    "seedScreening result",
  )
  return { assessmentId: assessment.id as string, profileId }
}

/** The 6-digit code an authenticator app would show for this key (RFC 6238, SHA-1, 30 s). */
export function totp(secret: string, now = Date.now()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  let bits = ""
  for (const c of secret.replace(/[\s=]/g, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0")
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)))
  const mac = createHmac("sha1", key).update(counter).digest()
  const at = mac[mac.length - 1] & 15
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0")
}

/** Headers a Vercel cron call carries. */
export const cronAuth = { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` }

/** Subjects of the emails the test mail server (Mailpit) has received for this address. */
export async function emailSubjects(to: string): Promise<string[]> {
  const base = process.env.MAILPIT_URL ?? "http://127.0.0.1:8025"
  const res = await fetch(`${base}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)
  const body = (await res.json()) as { messages?: { Subject: string }[] }
  return (body.messages ?? []).map((m) => m.Subject)
}

/** A staff member with this role, signed in to the staff panel with 2FA, in their own browser. */
export async function staffPage(browser: Browser, role: "super_admin" | "support" | "finance" | "engineering" | "read_only" | "clinical_reviewer") {
  const user = await createUser(`e2e-${role.replace("_", "-")}`)
  const { error } = await db().from("staff_members").insert({ user_id: user.id, email: user.email, role, added_by: "e2e" })
  if (error) throw new Error(`staffPage failed: ${error.message}`)
  const page = await (await browser.newContext()).newPage()
  await logIn(page, user.email)
  await page.goto("/staff")
  await page.waitForURL("**/staff/verify**")
  await page.getByLabel("6-digit code").fill(totp(await page.locator("code").first().innerText()))
  await page.getByRole("button", { name: "Continue" }).click()
  await page.getByRole("heading", { name: "Staff dashboard" }).waitFor()
  return { ...user, page }
}
