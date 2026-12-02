// Group reports for organisations: the rules that keep individuals from being
// picked out of the totals, the consent wording, and the monthly job.
// Spec: neurafiki/specs/2026-12-02-organisation-group-reports-design.md (private repo).
import type { SupabaseClient } from "@supabase/supabase-js"
import { isEnabled } from "@/lib/features"

/** An area is reported only once this many people have shared. */
export const MIN_PEOPLE = 10
/** Counts are rounded to the nearest multiple of this, so a count of 1 or 2 can't point at someone. */
export const ROUND_TO = 5
/** A share is removed after this many months. */
export const SHARE_MONTHS = 12
/** Kinds of organisation that may have reports. Not employers: consent to an employer is hard to call free. */
export const REPORT_ORG_TYPES = ["school", "clinic"] as const
export const ORG_TYPES = ["school", "clinic", "employer", "other"] as const
export type OrgType = (typeof ORG_TYPES)[number]
export const isOrgType = (v: unknown): v is OrgType => ORG_TYPES.includes(v as OrgType)

export const SHARE_CONSENT_VERSION = "2026-12-02"

/** The exact words a person agrees to; stored with each share. */
export function shareConsentText(orgName: string, forChild: boolean): string {
  const [your, You] = forChild ? ["your child's", "Your child"] : ["your", "You"]
  return (
    `Share a summary of this screening with ${orgName}. They will see only totals for the whole group: ` +
    `how many people shared, and how many were low, moderate or high in each area. ` +
    `They will not see ${your} name, answers or scores, or whether you shared. ` +
    `${You} can't be picked out: totals are rounded and shown only when at least ${MIN_PEOPLE} people have shared. ` +
    `You can stop sharing at any time from your account.`
  )
}

export const roundCount = (n: number) => Math.round(n / ROUND_TO) * ROUND_TO

export interface ShareRow {
  profile_id: string
  domain_name: string
  risk_level: string
  shared_at: string
}

export interface SnapshotRow {
  domain_name: string
  people: number
  low: number
  moderate: number
  high: number
}

/**
 * The totals for one organisation. Each person (profile) counts once per area,
 * by their most recent share. Areas with fewer than MIN_PEOPLE are left out
 * entirely, and every count is rounded.
 */
export function buildSnapshot(shares: ShareRow[]): SnapshotRow[] {
  const latest = new Map<string, ShareRow>()
  for (const s of shares) {
    const key = `${s.domain_name}|${s.profile_id}`
    const seen = latest.get(key)
    if (!seen || s.shared_at > seen.shared_at) latest.set(key, s)
  }
  const byDomain = new Map<string, { low: number; moderate: number; high: number }>()
  for (const s of latest.values()) {
    const d = byDomain.get(s.domain_name) ?? { low: 0, moderate: 0, high: 0 }
    if (s.risk_level === "low" || s.risk_level === "moderate" || s.risk_level === "high") d[s.risk_level]++
    byDomain.set(s.domain_name, d)
  }
  return [...byDomain]
    .map(([domain_name, d]) => ({ domain_name, total: d.low + d.moderate + d.high, ...d }))
    .filter((d) => d.total >= MIN_PEOPLE)
    .map(({ domain_name, total, low, moderate, high }) => ({
      domain_name,
      people: roundCount(total),
      low: roundCount(low),
      moderate: roundCount(moderate),
      high: roundCount(high),
    }))
    .sort((a, b) => a.domain_name.localeCompare(b.domain_name))
}

/** Reports are on for an organisation only if it is a school or clinic and staff switched it on for that organisation. */
export async function reportsOn(org: { id: string; org_type?: string | null }): Promise<boolean> {
  if (!(REPORT_ORG_TYPES as readonly string[]).includes(org.org_type ?? "")) return false
  return isEnabled("org.reports", { organizationId: org.id })
}

/** Organisations this person belongs to that they can share a screening summary with. */
export async function shareableOrgs(supabase: SupabaseClient, service: SupabaseClient, userId: string) {
  // The person's own session: RLS returns only their own membership rows.
  const { data: memberships } = await supabase.from("organization_members").select("organization_id").eq("user_id", userId)
  const ids = (memberships ?? []).map((m) => m.organization_id)
  if (!ids.length) return []
  const { data: orgs } = await service.from("organizations").select("id, name, org_type").in("id", ids)
  const on = await Promise.all((orgs ?? []).map((o) => reportsOn(o)))
  return (orgs ?? []).filter((_, i) => on[i]).map((o) => ({ id: o.id as string, name: o.name as string }))
}

/** First day of the month, UTC, as YYYY-MM-DD. */
export const periodFor = (now = new Date()) => `${now.toISOString().slice(0, 7)}-01`

/**
 * The monthly job (service role): drop shares older than SHARE_MONTHS, then write
 * this month's totals for every organisation with reports on. Writing again for
 * the same month replaces that month's rows.
 */
export async function runMonthlyOrgReports(service: SupabaseClient, now = new Date()) {
  const cutoff = new Date(now)
  cutoff.setUTCMonth(cutoff.getUTCMonth() - SHARE_MONTHS)
  const { error: oldError } = await service.from("organization_result_shares").delete().lt("shared_at", cutoff.toISOString())
  if (oldError) throw oldError

  const { data: orgs, error } = await service.from("organizations").select("id, org_type").in("org_type", [...REPORT_ORG_TYPES])
  if (error) throw error
  const period = periodFor(now)
  let written = 0
  for (const org of orgs ?? []) {
    if (!(await reportsOn(org))) continue
    // ponytail: reads every share row of the organisation; PostgREST caps a read at 1000 rows by default,
    // so page this (or aggregate in SQL) before an organisation has that many shares.
    const { data: shares, error: sharesError } = await service
      .from("organization_result_shares")
      .select("profile_id, domain_name, risk_level, shared_at")
      .eq("organization_id", org.id)
      .limit(10000)
    if (sharesError) throw sharesError
    const rows = buildSnapshot((shares ?? []) as ShareRow[])
    await service.from("organization_report_snapshots").delete().eq("organization_id", org.id).eq("period", period)
    if (rows.length) {
      const { error: insertError } = await service
        .from("organization_report_snapshots")
        .insert(rows.map((r) => ({ ...r, organization_id: org.id, period })))
      if (insertError) throw insertError
    }
    written++
  }
  return { period, organisations: written }
}
