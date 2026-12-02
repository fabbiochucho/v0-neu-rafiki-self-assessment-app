import { describe, it, expect } from "vitest"
import { buildProgress, changeText, sameBand, trendFor } from "@/lib/assessment/progress"

const screening = (id: string, date: string, respondent: string, adhd: number, autism?: number) => ({
  id,
  completed_at: date,
  respondent_type: respondent,
  results: [
    { domain_name: "ADHD", percentage_score: adhd, risk_level: "moderate" },
    ...(autism === undefined ? [] : [{ domain_name: "Autism Spectrum", percentage_score: autism, risk_level: "low" }]),
  ],
})

describe("buildProgress", () => {
  it("orders points oldest first and reports the change from the previous screening", () => {
    const [adhd] = buildProgress([screening("b", "2026-06-01T00:00:00Z", "self", 40), screening("a", "2026-01-01T00:00:00Z", "self", 62.5)])
    expect(adhd.points.map((p) => p.assessment_id)).toEqual(["a", "b"])
    expect(adhd.change).toBe(-22.5)
    expect(adhd.trend).toBe("fewer")
  })

  it("has no change with a single screening, or for an area screened once", () => {
    const progress = buildProgress([screening("a", "2026-01-01T00:00:00Z", "self", 50), screening("b", "2026-02-01T00:00:00Z", "self", 50, 20)])
    expect(buildProgress([screening("a", "2026-01-01T00:00:00Z", "self", 50)])[0].change).toBeNull()
    expect(progress.find((d) => d.domain === "Autism Spectrum")?.trend).toBeNull()
    expect(progress.find((d) => d.domain === "ADHD")?.trend).toBe("same")
  })

  it("compares only screenings answered by the same kind of respondent", () => {
    const [adhd] = buildProgress([
      screening("a", "2026-01-01T00:00:00Z", "parent_caregiver", 30),
      screening("b", "2026-02-01T00:00:00Z", "teacher", 80),
      screening("c", "2026-03-01T00:00:00Z", "parent_caregiver", 45),
    ])
    expect(adhd.change).toBe(15)
    expect(adhd.trend).toBe("more")
    const [teacherLast] = buildProgress([screening("a", "2026-01-01T00:00:00Z", "parent_caregiver", 30), screening("b", "2026-02-01T00:00:00Z", "teacher", 80)])
    expect(teacherLast.change).toBeNull()
  })

  it("widens the band for a short area to two answer steps", () => {
    expect(sameBand([120, 120])).toBe(5)
    expect(sameBand([15, 30])).toBe(14)
    expect(sameBand([null, undefined])).toBe(5)
    const short = (id: string, date: string, pct: number) => ({
      id,
      completed_at: date,
      respondent_type: "self",
      results: [{ domain_name: "ADHD", percentage_score: pct, risk_level: "low", max_possible_score: 15 }],
    })
    const [adhd] = buildProgress([short("a", "2026-01-01T00:00:00Z", 40), short("b", "2026-02-01T00:00:00Z", 50)])
    expect(adhd.change).toBe(10)
    expect(adhd.trend).toBe("same")
  })

  it("does not compare screenings that used different age groups", () => {
    const a = { ...screening("a", "2026-01-01T00:00:00Z", "parent_caregiver", 30), age_group: "Toddlers (2-5)" }
    const b = { ...screening("b", "2027-01-01T00:00:00Z", "parent_caregiver", 60), age_group: "Children/Adolescents (6-18)" }
    const [adhd] = buildProgress([a, b])
    expect(adhd.change).toBeNull()
    expect(adhd.reason).toBe("age_group")
    expect(changeText(adhd)).toMatch(/different age group/)
    expect(buildProgress([a, { ...b, age_group: a.age_group }])[0].change).toBe(30)
  })

  it("calls a change under five points about the same", () => {
    expect(trendFor(4.9)).toBe("same")
    expect(trendFor(-5)).toBe("fewer")
  })
})
