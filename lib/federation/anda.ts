// Outbound calls from Neu Rafiki to ANDA (server-only). Each call carries a
// request token signed with Neu Rafiki's Ed25519 key (lib/federation/jwt.ts).
import { getSiblingAppUrl } from "@/lib/federation/config"
import { signRequestToken } from "@/lib/federation/jwt"

interface Caller {
  localUserId: string
  remoteUserId: string
}

async function callAnda(caller: Caller, scope: string, path: string, init: RequestInit = {}) {
  const base = getSiblingAppUrl()
  if (!base) throw new Error("ANDA federation is not configured")
  const token = await signRequestToken({
    requesting_user_id: caller.localUserId,
    target_remote_user_id: caller.remoteUserId,
    scope,
  })
  return fetch(`${base}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  })
}

export interface CheckInSummaryPayload {
  learner_ref: string
  date: string // ISO 8601
  goal_title: string
  summary: string
  answers: { question_key: string; question: string; answer: string | string[] }[]
}

/** POST {ANDA}/api/federation/check-in-summary. Resolves true when ANDA accepted it. */
export async function sendCheckInSummary(caller: Caller, payload: CheckInSummaryPayload): Promise<boolean> {
  const res = await callAnda(caller, "check_in_summary", "/api/federation/check-in-summary", {
    method: "POST",
    body: JSON.stringify(payload),
  })
  return res.ok
}

export interface AndaEntitlements {
  product: "anda"
  plan: string
  entitlements: { iep: boolean; goals: boolean; progress: boolean; reports: boolean; support_team: boolean }
}

// ponytail: per-server-instance memory cache (5 min, the contract's TTL).
// Instances don't share it; move to a shared store if ANDA load matters.
const CACHE_MS = 5 * 60 * 1000
const entitlementsCache = new Map<string, { at: number; value: AndaEntitlements | null }>()

/** GET {ANDA}/api/federation/entitlements. null when ANDA says not linked (404) or on any failure. */
export async function fetchAndaEntitlements(caller: Caller): Promise<AndaEntitlements | null> {
  const key = `${caller.localUserId}:${caller.remoteUserId}`
  const hit = entitlementsCache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value

  let value: AndaEntitlements | null = null
  try {
    const res = await callAnda(caller, "entitlements", "/api/federation/entitlements")
    if (res.ok) {
      const body = await res.json()
      if (body?.product === "anda" && typeof body.plan === "string" && body.entitlements) value = body
    } else if (res.status !== 404) {
      return null // transient error: don't cache
    }
  } catch {
    return null
  }
  entitlementsCache.set(key, { at: Date.now(), value })
  return value
}

// ---- IMOYE (the daily-learning phone app that runs on ANDA accounts) ----------

// The person switches this on themselves on the Connections page; linking ANDA for
// screening sharing does not include it. Kept in the link's scopes.
// ponytail: the link row is the only record (no dated consent row); add a consents
// row of its own if the DPO wants the date each person agreed.
export const IMOYE_SCOPE = "imoye_summary"

/** The scopes a link should hold after the person switches the IMOYE summary on or off. */
export const scopesWithImoye = (scopes: string[] | null, on: boolean) => [
  ...(scopes ?? []).filter((s) => s !== IMOYE_SCOPE),
  ...(on ? [IMOYE_SCOPE] : []),
]

export interface ImoyeLearnerSummary {
  name: string
  reports_30_days: number
  last_report: string | null
  attendance: { present: number; late: number; left_early: number; absent: number }
  working_on: string[]
  mastered: string[]
  paused: number
}

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
const titles = (v: unknown) =>
  Array.isArray(v) ? v.filter((t): t is string => typeof t === "string").slice(0, 20).map((t) => t.slice(0, 200)) : []

/** Keeps only the fields the page shows; anything else ANDA sends is dropped. */
export function parseImoyeSummary(body: unknown): ImoyeLearnerSummary[] {
  const learners = (body as { learners?: unknown } | null)?.learners
  if (!Array.isArray(learners)) return []
  return learners
    .filter((l): l is Record<string, unknown> => !!l && typeof l === "object" && typeof (l as { name?: unknown }).name === "string")
    .map((l) => {
      const a = (l.attendance ?? {}) as Record<string, unknown>
      return {
        name: (l.name as string).slice(0, 100),
        reports_30_days: count(l.reports_30_days),
        last_report: typeof l.last_report === "string" && /^\d{4}-\d{2}-\d{2}$/.test(l.last_report) ? l.last_report : null,
        attendance: { present: count(a.present), late: count(a.late), left_early: count(a.left_early), absent: count(a.absent) },
        working_on: titles(l.working_on),
        mastered: titles(l.mastered),
        paused: count(l.paused),
      }
    })
}

/**
 * GET {ANDA}/api/federation/imoye-summary: a short summary for learners whose
 * ANDA record belongs to the linked account. Fetched each time and never
 * stored here. Empty on any failure, so the page simply shows nothing.
 */
export async function fetchAndaImoye(caller: Caller): Promise<ImoyeLearnerSummary[]> {
  try {
    const res = await callAnda(caller, IMOYE_SCOPE, "/api/federation/imoye-summary")
    return res.ok ? parseImoyeSummary(await res.json()) : []
  } catch {
    return []
  }
}
