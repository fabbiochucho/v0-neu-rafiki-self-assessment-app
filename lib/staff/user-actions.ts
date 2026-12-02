// Account actions staff can take from /staff/users. Used by the single-user page and by bulk
// actions; every successful change is written to the audit log. Server-only.
import { createServiceRoleClient } from "@/lib/supabase/service"
import { sendEmail } from "@/lib/email/mailer"
import { escapeHtml, siteUrl } from "@/lib/newsletter"
import type { Staff } from "@/lib/staff"
import { logAdminAction } from "@/lib/staff/audit"
import { isOrgType } from "@/lib/org-reports"

export type ActionResult = { ok: true; message: string } | { ok: false; message: string }

const BANNED = "876000h" // ~100 years; Supabase Auth rejects sign-in and token refresh while banned
export const RESTORE_DAYS = 30
const TAG = /^[a-z0-9][a-z0-9 -]{0,29}$/

async function status(uid: string) {
  const { data } = await createServiceRoleClient()
    .from("account_admin_status")
    .select("suspended_at, suspended_reason, deleted_at, delete_after")
    .eq("user_id", uid)
    .maybeSingle()
  return data
}

async function setStatus(staff: Staff, uid: string, patch: Record<string, unknown>) {
  const { error } = await createServiceRoleClient()
    .from("account_admin_status")
    .upsert({ user_id: uid, ...patch, updated_by: staff.email, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
  if (error) throw error
}

async function revoke(uid: string): Promise<number> {
  const { data } = await createServiceRoleClient().rpc("admin_revoke_sessions", { p_user: uid })
  return typeof data === "number" ? data : 0
}

export async function suspendUser(staff: Staff, uid: string, reason: string, batch?: string): Promise<ActionResult> {
  if (uid === staff.userId) return { ok: false, message: "You can't suspend yourself." }
  const before = await status(uid)
  if (before?.suspended_at) return { ok: true, message: "Already suspended." }
  const { error } = await createServiceRoleClient().auth.admin.updateUserById(uid, { ban_duration: BANNED })
  if (error) return { ok: false, message: error.message }
  await setStatus(staff, uid, { suspended_at: new Date().toISOString(), suspended_reason: reason.slice(0, 500) })
  const sessions = await revoke(uid)
  await logAdminAction(staff, "users.suspend", { type: "user", id: uid, before, after: { reason, sessions_revoked: sessions, batch } })
  return { ok: true, message: "Suspended and signed out everywhere." }
}

export async function unsuspendUser(staff: Staff, uid: string, batch?: string): Promise<ActionResult> {
  const before = await status(uid)
  if (!before?.suspended_at) return { ok: true, message: "Not suspended." }
  if (before.deleted_at) return { ok: false, message: "This account is deleted. Restore it instead." }
  const { error } = await createServiceRoleClient().auth.admin.updateUserById(uid, { ban_duration: "none" })
  if (error) return { ok: false, message: error.message }
  await setStatus(staff, uid, { suspended_at: null, suspended_reason: null })
  await logAdminAction(staff, "users.unsuspend", { type: "user", id: uid, before, after: { suspended_at: null, batch } })
  return { ok: true, message: "Suspension lifted." }
}

export async function revokeSessions(staff: Staff, uid: string): Promise<ActionResult> {
  const n = await revoke(uid)
  await logAdminAction(staff, "users.revoke_sessions", { type: "user", id: uid, after: { sessions_revoked: n } })
  return { ok: true, message: `Signed out of ${n} session${n === 1 ? "" : "s"}.` }
}

export async function verifyEmail(staff: Staff, uid: string): Promise<ActionResult> {
  const db = createServiceRoleClient()
  const { data: before } = await db.auth.admin.getUserById(uid)
  if (before.user?.email_confirmed_at) return { ok: true, message: "Email already confirmed." }
  const { error } = await db.auth.admin.updateUserById(uid, { email_confirm: true })
  if (error) return { ok: false, message: error.message }
  await logAdminAction(staff, "users.verify_email", { type: "user", id: uid, before: { email_confirmed_at: null }, after: { email_confirmed: true } })
  return { ok: true, message: "Email marked as confirmed." }
}

/** Emails the person a link to set a new password, and signs them out everywhere. */
export async function forcePasswordReset(staff: Staff, uid: string): Promise<ActionResult> {
  const db = createServiceRoleClient()
  const { data: u } = await db.auth.admin.getUserById(uid)
  const email = u.user?.email
  if (!email) return { ok: false, message: "This account has no email." }
  const { data, error } = await db.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo: `${siteUrl()}/auth/update-password` },
  })
  const link = data?.properties?.action_link
  if (error || !link) return { ok: false, message: error?.message ?? "Couldn't create the reset link." }
  const { sent } = await sendEmail({
    to: email,
    subject: "Set a new password for NeuRafiki",
    html: resetHtml(link),
    text: `Our team has asked you to set a new password for your NeuRafiki account.

Set a new password: ${link}

The link works once. If you didn't expect this, contact privacy@becomechange.institute.`,
  }).catch(() => ({ sent: false }))
  if (!sent) return { ok: false, message: "The email didn't send. Check the SMTP settings." }
  const sessions = await revoke(uid)
  await logAdminAction(staff, "users.force_password_reset", { type: "user", id: uid, after: { email_sent: true, sessions_revoked: sessions } })
  return { ok: true, message: "Reset email sent, and the account is signed out everywhere." }
}

/** Soft delete: suspended at once, then permanently deleted after RESTORE_DAYS unless restored. */
export async function softDeleteUser(staff: Staff, uid: string, reason: string): Promise<ActionResult> {
  if (uid === staff.userId) return { ok: false, message: "You can't delete your own account here." }
  const before = await status(uid)
  if (before?.deleted_at) return { ok: true, message: "Already scheduled for deletion." }
  const { error } = await createServiceRoleClient().auth.admin.updateUserById(uid, { ban_duration: BANNED })
  if (error) return { ok: false, message: error.message }
  const now = Date.now()
  const deleteAfter = new Date(now + RESTORE_DAYS * 86_400_000).toISOString()
  await setStatus(staff, uid, {
    suspended_at: before?.suspended_at ?? new Date(now).toISOString(),
    deleted_at: new Date(now).toISOString(),
    delete_after: deleteAfter,
    deleted_reason: reason.slice(0, 500),
  })
  await revoke(uid)
  await logAdminAction(staff, "users.soft_delete", { type: "user", id: uid, before, after: { delete_after: deleteAfter, reason } })
  return { ok: true, message: `Scheduled for permanent deletion on ${deleteAfter.slice(0, 10)}. You can restore it until then.` }
}

export async function restoreUser(staff: Staff, uid: string): Promise<ActionResult> {
  const before = await status(uid)
  if (!before?.deleted_at) return { ok: true, message: "Not deleted." }
  const { error } = await createServiceRoleClient().auth.admin.updateUserById(uid, { ban_duration: "none" })
  if (error) return { ok: false, message: error.message }
  await setStatus(staff, uid, { suspended_at: null, suspended_reason: null, deleted_at: null, delete_after: null, deleted_reason: null })
  await logAdminAction(staff, "users.restore", { type: "user", id: uid, before, after: { deleted_at: null } })
  return { ok: true, message: "Account restored and can sign in again." }
}

/**
 * Create an organisation with this account as its admin. Staff only: people can't create
 * organisations themselves (scripts/036 removes that database rule).
 */
export async function createOrganization(staff: Staff, uid: string, rawName: string, orgType: string): Promise<ActionResult> {
  const name = rawName.trim()
  if (!name || name.length > 120) return { ok: false, message: "Give the organisation a name of up to 120 characters." }
  // The kind decides whether group reports can ever be switched on (schools and clinics only).
  if (!isOrgType(orgType)) return { ok: false, message: "Choose what kind of organisation this is." }
  const db = createServiceRoleClient()
  const { data: org, error } = await db.from("organizations").insert({ name, admin_user_id: uid, org_type: orgType }).select("id").single()
  if (error) return { ok: false, message: error.message }
  // /admin checks organization_members.role = 'admin', so the admin needs a membership row too.
  const { error: memberError } = await db.from("organization_members").insert({ organization_id: org.id, user_id: uid, role: "admin" })
  if (memberError) {
    await db.from("organizations").delete().eq("id", org.id)
    return { ok: false, message: memberError.message }
  }
  await logAdminAction(staff, "organizations.create", { type: "organization", id: org.id, after: { name, admin_user_id: uid, org_type: orgType } })
  return { ok: true, message: `Organisation "${name}" created (ID ${org.id}). This person can now manage it at /admin.` }
}

/** Set what kind of organisation this is. Only schools and clinics can ever have group reports. */
export async function setOrganizationType(staff: Staff, orgId: string, orgType: string): Promise<ActionResult> {
  if (!isOrgType(orgType)) return { ok: false, message: "Choose what kind of organisation this is." }
  const db = createServiceRoleClient()
  const { data: before } = await db.from("organizations").select("name, org_type").eq("id", orgId).maybeSingle()
  if (!before) return { ok: false, message: "Organisation not found." }
  if (before.org_type === orgType) return { ok: true, message: "No change." }
  const { error } = await db.from("organizations").update({ org_type: orgType }).eq("id", orgId)
  if (error) return { ok: false, message: error.message }
  await logAdminAction(staff, "organizations.set_type", { type: "organization", id: orgId, before: { org_type: before.org_type }, after: { org_type: orgType } })
  return { ok: true, message: `"${before.name}" is now recorded as: ${orgType}.` }
}

export async function addTag(staff: Staff, uid: string, rawTag: string, batch?: string): Promise<ActionResult> {
  const tag = rawTag.trim().toLowerCase()
  if (!TAG.test(tag)) return { ok: false, message: "Tags are up to 30 lowercase letters, numbers, spaces or dashes." }
  const { error } = await createServiceRoleClient()
    .from("account_tags")
    .upsert({ user_id: uid, tag, added_by: staff.email }, { onConflict: "user_id,tag", ignoreDuplicates: true })
  if (error) return { ok: false, message: error.message }
  await logAdminAction(staff, "users.tag_add", { type: "user", id: uid, after: { tag, batch } })
  return { ok: true, message: `Tagged "${tag}".` }
}

export async function removeTag(staff: Staff, uid: string, rawTag: string, batch?: string): Promise<ActionResult> {
  const tag = rawTag.trim().toLowerCase()
  const { error } = await createServiceRoleClient().from("account_tags").delete().eq("user_id", uid).eq("tag", tag)
  if (error) return { ok: false, message: error.message }
  await logAdminAction(staff, "users.tag_remove", { type: "user", id: uid, before: { tag }, after: { batch } })
  return { ok: true, message: `Removed "${tag}".` }
}

function resetHtml(link: string): string {
  const url = escapeHtml(link)
  return `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:0;background:#f5f5f4;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1f2937;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f4;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="height:6px;line-height:6px;font-size:0;background:#171717;">&nbsp;</td></tr>
<tr><td style="padding:24px 32px 8px 32px;font-size:22px;font-weight:800;color:#171717;">NeuRafiki<span style="display:block;font-size:12px;font-weight:500;color:#6b7280;">becomechange.institute</span></td></tr>
<tr><td style="padding:16px 32px 24px 32px;">
<h1 style="margin:0 0 12px 0;font-size:24px;color:#111827;">Set a new password</h1>
<p style="margin:0 0 20px 0;font-size:16px;line-height:1.55;color:#374151;">Our team has asked you to set a new password for your NeuRafiki account. You've been signed out on all your devices.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:8px;background:#171717;"><a href="${url}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">Set a new password</a></td></tr></table>
<p style="margin:16px 0 0 0;font-size:13px;color:#6b7280;">The link works once. If you didn't expect this, contact privacy@becomechange.institute.</p>
</td></tr>
<tr><td style="background:#1f2937;padding:20px 32px;"><p style="margin:0;font-size:12px;color:#9ca3af;">NeuRafiki by DiBadili Institute &middot; P.O. Box 2550, Festac Town, Lagos, Nigeria &middot; <a href="${siteUrl()}/privacy" style="color:#e5e7eb;">Privacy</a></p></td></tr>
</table></td></tr></table></body></html>`
}
