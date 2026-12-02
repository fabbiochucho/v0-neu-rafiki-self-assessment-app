// Comparing one profile's completed screenings over time. Pure: used by the
// progress page, its chart and the progress PDF.
import type { SupabaseClient } from "@supabase/supabase-js"

export interface CompletedScreening {
  id: string
  completed_at: string
  respondent_type: string
  results: { domain_name: string; percentage_score: number; risk_level: string }[]
}

export interface ProgressPoint {
  assessment_id: string
  date: string
  respondent_type: string
  percentage: number
  risk_level: string
}

export type Trend = "fewer" | "more" | "same"

export interface DomainProgress {
  domain: string
  points: ProgressPoint[]
  /** Latest score minus the one before it from the same kind of respondent, in percentage points. Null with nothing to compare. */
  change: number | null
  trend: Trend | null
}

/**
 * A change smaller than this many percentage points is called "about the same".
 * ponytail: a fixed band, not a statistical reliable-change measure. Replace it
 * if the clinical reviewer supplies one for each area.
 */
export const SAME_BAND = 5

export function trendFor(change: number): Trend {
  return Math.abs(change) < SAME_BAND ? "same" : change < 0 ? "fewer" : "more"
}

/** Plain words for a trend. A lower score means fewer differences were noticed; it is not called better or worse. */
export const TREND_TEXT: Record<Trend, string> = {
  fewer: "Fewer indicators noticed than last time",
  more: "More indicators noticed than last time",
  same: "About the same as last time",
}

/**
 * One series per area, oldest first. The change compares the latest screening
 * only with the previous one answered by the same kind of respondent: a
 * parent's and a teacher's answers are not comparable.
 */
export function buildProgress(screenings: CompletedScreening[]): DomainProgress[] {
  const sorted = [...screenings].sort((a, b) => a.completed_at.localeCompare(b.completed_at))
  const byDomain = new Map<string, ProgressPoint[]>()
  for (const s of sorted) {
    for (const r of s.results) {
      const points = byDomain.get(r.domain_name) ?? []
      points.push({
        assessment_id: s.id,
        date: s.completed_at,
        respondent_type: s.respondent_type,
        percentage: Number(r.percentage_score),
        risk_level: r.risk_level,
      })
      byDomain.set(r.domain_name, points)
    }
  }
  return [...byDomain].map(([domain, points]) => {
    const latest = points[points.length - 1]
    const previous = points.slice(0, -1).reverse().find((p) => p.respondent_type === latest.respondent_type)
    const change = previous ? Math.round((latest.percentage - previous.percentage) * 10) / 10 : null
    return { domain, points, change, trend: change === null ? null : trendFor(change) }
  })
}

/** A profile the signed-in person owns, with its completed screenings. Null if it isn't theirs. */
export async function loadProfileProgress(supabase: SupabaseClient, userId: string, profileId: string) {
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("id, full_name, preferred_name")
    .eq("id", profileId)
    .eq("user_id", userId)
    .maybeSingle()
  if (!profile) return null
  const { data } = await supabase
    .from("assessments")
    .select("id, completed_at, respondent_type, assessment_results(domain_name, percentage_score, risk_level)")
    .eq("profile_id", profileId)
    .eq("status", "completed")
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: true })
  const screenings: CompletedScreening[] = (data ?? []).map((a: any) => ({
    id: a.id,
    completed_at: a.completed_at,
    respondent_type: a.respondent_type,
    results: a.assessment_results ?? [],
  }))
  return { name: (profile.preferred_name || profile.full_name) as string, screenings, progress: buildProgress(screenings) }
}
