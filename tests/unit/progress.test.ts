import { describe, it, expect } from "vitest"
import { buildProgress, trendFor } from "@/lib/assessment/progress"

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

  it("calls a change under five points about the same", () => {
    expect(trendFor(4.9)).toBe("same")
    expect(trendFor(-5)).toBe("fewer")
  })
})
