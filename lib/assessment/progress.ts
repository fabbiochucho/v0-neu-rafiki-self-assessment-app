// Comparing one profile's completed screenings over time. Pure: used by the
// progress page, its chart and the progress PDF.
import type { SupabaseClient } from "@supabase/supabase-js"

export interface CompletedScreening {
  id: string
  completed_at: string
  respondent_type: string
  /** The question set used (questions.age_group), when known. */
  age_group?: string | null
  results: { domain_name: string; percentage_score: number; risk_level: string; max_possible_score?: number | null }[]
}

export interface ProgressPoint {
  assessment_id: string
  date: string
  respondent_type: string
  age_group: string | null
  percentage: number
  risk_level: string
  max: number | null
}

export type Trend = "fewer" | "more" | "same"

export interface DomainProgress {
  domain: string
  points: ProgressPoint[]
  /** Latest score minus the one before it from the same kind of respondent, in percentage points. Null with nothing to compare. */
  change: number | null
  trend: Trend | null
  /** Changes smaller than this many points count as "about the same" for this area. */
  band: number
  /** Why there is no change: no earlier screening to compare, or the earlier one used another age group's questions. */
  reason: "first" | "age_group" | null
}

/** The smallest band, in percentage points. */
export const SAME_BAND = 5

/**
 * How big a change must be before it is reported. At least SAME_BAND points,
 * and at least two answer steps: in a short area one changed answer moves the
 * percentage a lot (100 / highest possible score), so a fixed 5 points would
 * report noise as change.
 * ponytail: a rule of thumb, not a statistical reliable-change measure. Replace
 * it if the clinical reviewer supplies one for each area.
 */
export function sameBand(maxScores: (number | null | undefined)[]): number {
  const known = maxScores.filter((m): m is number => typeof m === "number" && m > 0)
  return known.length ? Math.max(SAME_BAND, Math.ceil(200 / Math.min(...known))) : SAME_BAND
}

export function trendFor(change: number, band = SAME_BAND): Trend {
  return Math.abs(change) < band ? "same" : change < 0 ? "fewer" : "more"
}

/** Plain words for a trend. A lower score means fewer differences were noticed; it is not called better or worse. */
export const TREND_TEXT: Record<Trend, string> = {
  fewer: "Fewer indicators noticed than last time",
  more: "More indicators noticed than last time",
  same: "About the same as last time",
}

/** The line shown for an area on the progress page and in the PDF. */
export function changeText(d: DomainProgress): string {
  if (d.trend && d.change !== null) return `${TREND_TEXT[d.trend]} (${d.change > 0 ? "+" : ""}${d.change} points)`
  return d.reason === "age_group"
    ? "Not compared: the last assessment used a different age group's questions"
    : "Nothing to compare yet"
}

/**
 * One series per area, oldest first. The latest screening is compared only
 * with the previous one answered by the same kind of respondent (a parent's
 * and a teacher's answers are not comparable), and only if both used the same
 * age group's questions.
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
        age_group: s.age_group ?? null,
        percentage: Number(r.percentage_score),
        risk_level: r.risk_level,
        max: r.max_possible_score ?? null,
      })
      byDomain.set(r.domain_name, points)
    }
  }
  return [...byDomain].map(([domain, points]) => {
    const latest = points[points.length - 1]
    const previous = points.slice(0, -1).reverse().find((p) => p.respondent_type === latest.respondent_type)
    const band = sameBand([latest.max, previous?.max])
    if (!previous) return { domain, points, change: null, trend: null, band, reason: "first" as const }
    if (previous.age_group && latest.age_group && previous.age_group !== latest.age_group) {
      return { domain, points, change: null, trend: null, band, reason: "age_group" as const }
    }
    const change = Math.round((latest.percentage - previous.percentage) * 10) / 10
    return { domain, points, change, trend: trendFor(change, band), band, reason: null }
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
    .select("id, completed_at, respondent_type, assessment_results(domain_name, percentage_score, risk_level, max_possible_score)")
    .eq("profile_id", profileId)
    .eq("status", "completed")
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: true })

  // Which age group's questions each screening used: the screening doesn't store
  // it, so read it from one answered question.
  // ponytail: one small query per screening; store age_group on assessments if this gets slow.
  const firstAnswers = await Promise.all(
    (data ?? []).map((a: any) =>
      supabase.from("assessment_responses").select("assessment_id, question_id").eq("assessment_id", a.id).limit(1).maybeSingle(),
    ),
  )
  const questionOf = new Map(firstAnswers.filter((r) => r.data).map((r) => [r.data!.assessment_id as string, r.data!.question_id as string]))
  const { data: questionRows } = questionOf.size
    ? await supabase.from("questions").select("id, age_group").in("id", [...new Set(questionOf.values())])
    : { data: [] as { id: string; age_group: string }[] }
  const ageGroupOf = new Map((questionRows ?? []).map((q) => [q.id, q.age_group]))

  const screenings: CompletedScreening[] = (data ?? []).map((a: any) => ({
    id: a.id,
    completed_at: a.completed_at,
    respondent_type: a.respondent_type,
    age_group: ageGroupOf.get(questionOf.get(a.id) ?? "") ?? null,
    results: a.assessment_results ?? [],
  }))
  return { name: (profile.preferred_name || profile.full_name) as string, screenings, progress: buildProgress(screenings) }
}
