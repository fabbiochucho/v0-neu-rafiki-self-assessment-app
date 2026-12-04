import type { SupabaseClient } from "@supabase/supabase-js"
import { sendEmail } from "@/lib/email/mailer"
import { siteUrl } from "@/lib/newsletter"

// Owner decision (Oct 2026): an organisation's primary admin must hand over
// to another member before leaving. If they're the only member, they can
// close it: it's deleted after a 30-day grace period, with an export option.
// Members' personal accounts always stay theirs.
export const CLOSURE_GRACE_DAYS = 30

export function closingDate(from = new Date()): string {
  return new Date(from.getTime() + CLOSURE_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString()
}

/** Loads an organisation only if `userId` is its primary admin. */
export async function getAdministeredOrg(service: SupabaseClient, orgId: string, userId: string) {
  const { data } = await service
    .from("organizations")
    .select("id, name, admin_user_id, closing_at, created_at")
    .eq("id", orgId)
    .eq("admin_user_id", userId)
    .maybeSingle()
  return data
}

/** Members other than the primary admin, with their emails. */
export async function otherMembers(service: SupabaseClient, orgId: string, adminId: string) {
  const { data } = await service
    .from("organization_members")
    .select("user_id, role")
    .eq("organization_id", orgId)
    .neq("user_id", adminId)
  const ids = (data ?? []).map((m) => m.user_id as string)
  const { data: profiles } = ids.length ? await service.from("profiles").select("id, email").in("id", ids) : { data: [] }
  const email = new Map((profiles ?? []).map((p) => [p.id as string, (p.email as string | null) ?? null]))
  return (data ?? []).map((m) => ({ user_id: m.user_id as string, role: m.role as string, email: email.get(m.user_id as string) ?? null }))
}

/**
 * Deletes organisations whose grace period has ended. Members' assessments
 * and profiles are detached first (organization_id -> null) so personal
 * records are kept; memberships and bulk enrolments cascade with the org.
 */
export async function closeDueOrganizations(service: SupabaseClient, now = new Date()) {
  const { data: due, error } = await service.from("organizations").select("id").lte("closing_at", now.toISOString())
  if (error) throw error
  const closed: string[] = []
  for (const { id } of due ?? []) {
    const detach1 = await service.from("assessments").update({ organization_id: null }).eq("organization_id", id)
    const detach2 = await service.from("profiles").update({ organization_id: null }).eq("organization_id", id)
    if (detach1.error || detach2.error) continue
    const { error: delError } = await service.from("organizations").delete().eq("id", id)
    if (!delError) closed.push(id)
  }
  return closed
}

export const MEMBER_ROLES = ["admin", "teacher", "hr_staff", "member"] as const
export type MemberRole = (typeof MEMBER_ROLES)[number]

// ponytail: a fixed cap on open invitations per organisation, so an admin can't use invitations to
// send email in bulk. Raise it, or make it per plan, if a large school needs more at once.
export const MAX_OPEN_INVITATIONS = 500

/**
 * Invites one person by email. They become a member only when they accept on their Account page
 * (migration 045). Does the same thing, and says the same thing, whether or not the email already
 * has an account, so an admin can't use this to find out who uses NeuRafiki. Shared by single
 * invites and bulk CSV.
 */
export async function inviteMember(
  service: SupabaseClient,
  org: { id: string; name: string },
  input: { email: string; role: MemberRole },
  invitedBy: string,
): Promise<void> {
  const email = input.email.trim().toLowerCase()
  const now = new Date().toISOString()
  const { data: open } = await service
    .from("organization_invitations")
    .select("id, email")
    .eq("organization_id", org.id)
    .gt("expires_at", now)
  const existing = (open ?? []).find((i) => i.email === email)
  if (existing) {
    // Already invited: update the role, don't email again.
    const { error } = await service.from("organization_invitations").update({ role: input.role }).eq("id", existing.id)
    if (error) throw error
    return
  }
  if ((open ?? []).length >= MAX_OPEN_INVITATIONS) throw new Error("Too many open invitations. Cancel some, or wait for people to accept.")
  const { error } = await service
    .from("organization_invitations")
    .upsert(
      { organization_id: org.id, email, role: input.role, invited_by: invitedBy, created_at: now, expires_at: closingDate() },
      { onConflict: "organization_id,email" },
    )
  if (error) throw error
  // The email says nothing about health or screening results, only that they were invited.
  await sendEmail({
    to: email,
    subject: `You're invited to join ${org.name} on NeuRafiki`,
    text: `${org.name} has invited you to join its organisation on NeuRafiki.

To accept, sign in at ${siteUrl()}/account (or create an account with this email address first), then choose Accept under "Organisation invitations". You can also decline there, or simply ignore this email: the invitation ends after ${CLOSURE_GRACE_DAYS} days.

Joining does not show the organisation your screenings or results.

If you didn't expect this, you can ignore it, or tell us at privacy@becomechange.institute.`,
  }).catch(() => console.error("organisation invitation: email failed"))
}

const orgName = (o: unknown) => ((Array.isArray(o) ? o[0] : o) as { name: string } | null)?.name ?? "an organisation"

/** Open invitations for this email address (the signed-in person's own, confirmed, email). */
export async function invitationsFor(service: SupabaseClient, email: string) {
  const { data } = await service
    .from("organization_invitations")
    .select("id, role, expires_at, organizations(name)")
    .eq("email", email.trim().toLowerCase())
    .gt("expires_at", new Date().toISOString())
  return (data ?? []).map((i) => ({ id: i.id as string, role: i.role as MemberRole, expiresAt: i.expires_at as string, orgName: orgName(i.organizations) }))
}

/** Organisations this person belongs to but doesn't run (those are handed over or closed instead). */
export async function membershipsOf(service: SupabaseClient, userId: string) {
  const { data } = await service
    .from("organization_members")
    .select("organization_id, role, organizations(name, admin_user_id)")
    .eq("user_id", userId)
  return (data ?? [])
    .filter((m) => ((Array.isArray(m.organizations) ? m.organizations[0] : m.organizations) as { admin_user_id: string | null } | null)?.admin_user_id !== userId)
    .map((m) => ({ orgId: m.organization_id as string, role: m.role as MemberRole, orgName: orgName(m.organizations) }))
}

/**
 * Accepts or declines an invitation. Only for the person it was sent to: the invitation's email must
 * be the caller's own confirmed email. Either way the invitation is used up.
 */
export async function answerInvitation(
  service: SupabaseClient,
  user: { id: string; email?: string | null; email_confirmed_at?: string | null },
  invitationId: string,
  accept: boolean,
): Promise<boolean> {
  if (!user.email || !user.email_confirmed_at) return false
  const { data: inv } = await service
    .from("organization_invitations")
    .select("id, organization_id, role")
    .eq("id", invitationId)
    .eq("email", user.email.toLowerCase())
    .gt("expires_at", new Date().toISOString())
    .maybeSingle()
  if (!inv) return false
  if (accept) {
    const { error } = await service
      .from("organization_members")
      .upsert({ organization_id: inv.organization_id, user_id: user.id, role: inv.role }, { onConflict: "organization_id,user_id", ignoreDuplicates: true })
    if (error) return false
  }
  await service.from("organization_invitations").delete().eq("id", inv.id)
  return true
}

/** Leaves an organisation. The primary admin can't: they hand over or close it first. */
export async function leaveOrganisation(service: SupabaseClient, userId: string, orgId: string): Promise<boolean> {
  const { data: org } = await service.from("organizations").select("admin_user_id").eq("id", orgId).maybeSingle()
  if (!org || org.admin_user_id === userId) return false
  const { error } = await service.from("organization_members").delete().eq("organization_id", orgId).eq("user_id", userId)
  return !error
}
