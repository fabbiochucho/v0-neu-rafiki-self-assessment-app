// Feature switches managed on /staff/features (scripts/030). A feature with no row is on.
// Order: kill switch, then the most specific target (user, organisation, plan), then the
// global switch and the percentage rollout. Server-side only.
import { createServiceRoleClient } from "@/lib/supabase/service"
import { getPlan } from "@/lib/entitlements"

export const FEATURES = {
  "ai.companion": "AI companion",
  "ai.ask": "Approved answers (companion and /ask)",
  "ai.companion.freeform": "Companion general reply when no approved answer",
  "ai.ask.handoff": "Ask a clinician (needs a clinical reviewer)",
  "assessment.start": "Starting an assessment",
  check_ins: "Check-ins",
  "org.reports": "Group reports for an organisation (set per organisation ID)",
} as const
export type FeatureKey = keyof typeof FEATURES
/**
 * Switches that are OFF when they have no row or can't be read (fail closed): approved answers and the
 * clinician hand-off must never switch on by accident, e.g. if code ships before migration 031 is applied.
 */
export const FEATURE_DEFAULT_OFF: ReadonlySet<FeatureKey> = new Set<FeatureKey>(["ai.ask", "ai.ask.handoff", "org.reports"])

export const isFeatureKey = (k: unknown): k is FeatureKey => typeof k === "string" && k in FEATURES

export interface FeatureControl {
  key: string
  enabled: boolean
  killed: boolean
  rollout_percent: number
}
export interface FeatureTarget {
  scope: "user" | "organization" | "plan"
  scope_value: string
  enabled: boolean
}
export interface FeatureContext {
  userId?: string | null
  organizationId?: string | null
  plan?: string | null
}

/** Stable 0-99 bucket, so a person stays in or out of a percentage rollout. FNV-1a. */
export function bucket(key: string, userId: string): number {
  let h = 0x811c9dc5
  for (const c of `${key}:${userId}`) {
    h ^= c.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h % 100
}

export function resolveFeature(
  control: FeatureControl | null,
  targets: FeatureTarget[],
  ctx: FeatureContext,
  whenMissing = true,
): boolean {
  if (!control) return whenMissing
  if (control.killed) return false
  const pick = (scope: FeatureTarget["scope"], value?: string | null) =>
    value ? targets.find((t) => t.scope === scope && t.scope_value === value) : undefined
  const target = pick("user", ctx.userId) ?? pick("organization", ctx.organizationId) ?? pick("plan", ctx.plan)
  if (target) return target.enabled
  if (!control.enabled) return false
  if (control.rollout_percent >= 100) return true
  return !!ctx.userId && bucket(control.key, ctx.userId) < control.rollout_percent
}

// ponytail: per-instance 30-second cache; a change on /staff/features takes up to 30 s to reach
// every server instance. Move to a shared cache if switches ever need to be instant everywhere.
const TTL_MS = 30_000
const cache = new Map<string, { at: number; control: FeatureControl | null; targets: FeatureTarget[] }>()

export function clearFeatureCache(key?: string) {
  if (key) cache.delete(key)
  else cache.clear()
}

async function load(key: FeatureKey) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit
  const db = createServiceRoleClient()
  const [{ data: control, error }, { data: targets }] = await Promise.all([
    db.from("feature_controls").select("key, enabled, killed, rollout_percent").eq("key", key).maybeSingle(),
    db.from("feature_targets").select("scope, scope_value, enabled").eq("feature_key", key),
  ])
  if (error) throw error
  const entry = { at: Date.now(), control: (control as FeatureControl | null) ?? null, targets: (targets ?? []) as FeatureTarget[] }
  cache.set(key, entry)
  return entry
}

/** Is this feature on for this person? Fails open (on) if the switches can't be read, except FEATURE_DEFAULT_OFF. */
export async function isEnabled(key: FeatureKey, ctx: FeatureContext = {}): Promise<boolean> {
  try {
    const { control, targets } = await load(key)
    // Look up the person's organisation and plan only when a target needs them.
    const userId = ctx.userId
    if (control && !control.killed && userId) {
      const db = createServiceRoleClient()
      if (ctx.organizationId === undefined && targets.some((t) => t.scope === "organization")) {
        const { data } = await db.from("profiles").select("organization_id").eq("id", userId).maybeSingle()
        ctx = { ...ctx, organizationId: data?.organization_id ?? null }
      }
      if (ctx.plan === undefined && targets.some((t) => t.scope === "plan")) {
        ctx = { ...ctx, plan: await getPlan(db, userId) }
      }
    }
    return resolveFeature(control, targets, ctx, !FEATURE_DEFAULT_OFF.has(key))
  } catch {
    const fallback = !FEATURE_DEFAULT_OFF.has(key)
    console.error(`feature switch ${key} unreadable; treating as ${fallback ? "on" : "off"}`)
    return fallback
  }
}

export const FEATURE_OFF_MESSAGE = "This feature is switched off at the moment. Please try again later."
