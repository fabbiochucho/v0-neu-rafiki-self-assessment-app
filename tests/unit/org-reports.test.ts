import { describe, it, expect } from "vitest"
import { MIN_PEOPLE, buildSnapshot, periodFor, roundCount, shareConsentText } from "@/lib/org-reports"

const share = (profile: number, level: string, domain = "ADHD", at = "2026-11-01T00:00:00Z") => ({
  profile_id: `p${profile}`,
  domain_name: domain,
  risk_level: level,
  shared_at: at,
})

describe("buildSnapshot", () => {
  it("leaves out an area with fewer than the minimum number of people", () => {
    const nine = Array.from({ length: MIN_PEOPLE - 1 }, (_, i) => share(i, "low"))
    expect(buildSnapshot(nine)).toEqual([])
    expect(buildSnapshot([...nine, share(99, "high")])).toHaveLength(1)
  })

  it("rounds every count to the nearest five, so one or two people never show", () => {
    const shares = [...Array.from({ length: 11 }, (_, i) => share(i, "low")), share(20, "high"), share(21, "high")]
    expect(buildSnapshot(shares)).toEqual([{ domain_name: "ADHD", people: 15, low: 10, moderate: 0, high: 0 }])
  })

  it("counts each person once per area, by their latest share", () => {
    const shares = [
      ...Array.from({ length: 10 }, (_, i) => share(i, "low")),
      share(0, "high", "ADHD", "2026-11-20T00:00:00Z"),
      share(0, "high", "ADHD", "2026-11-21T00:00:00Z"),
      share(1, "high", "ADHD", "2026-11-20T00:00:00Z"),
      share(2, "high", "ADHD", "2026-11-20T00:00:00Z"),
    ]
    const [adhd] = buildSnapshot(shares)
    expect(adhd.people).toBe(10)
    expect(adhd.low).toBe(5) // 7 rounds to 5
    expect(adhd.high).toBe(5) // 3 rounds to 5
  })

  it("decides the minimum separately for each area", () => {
    const shares = [...Array.from({ length: 10 }, (_, i) => share(i, "moderate")), share(1, "low", "Autism Spectrum")]
    expect(buildSnapshot(shares).map((r) => r.domain_name)).toEqual(["ADHD"])
  })
})

describe("helpers", () => {
  it("rounds and dates", () => {
    expect([0, 2, 3, 7, 8].map(roundCount)).toEqual([0, 0, 5, 5, 10])
    expect(periodFor(new Date("2026-12-17T10:00:00Z"))).toBe("2026-12-01")
  })

  it("words the consent for a child's profile", () => {
    expect(shareConsentText("Hope School", true)).toContain("your child's name")
    expect(shareConsentText("Hope School", false)).toContain("your name")
    expect(shareConsentText("Hope School", false)).toContain("Hope School")
  })
})

describe("settle (no month-to-month comparison)", () => {
  const c = (low: number, high = 0, domain_name = "ADHD") => ({ domain_name, low, moderate: 0, high })

  it("keeps the numbers on show when fewer than MIN_CHANGE people joined, even if the newcomer is the only high", async () => {
    const { settle, toSnapshot, MIN_CHANGE } = await import("@/lib/org-reports")
    const shown = [c(12)]
    const kept = settle([c(12, 1)], shown)
    expect(kept).toEqual(shown)
    expect(toSnapshot(kept)).toEqual(toSnapshot(shown))
    expect(settle([c(12, MIN_CHANGE - 1)], shown)).toEqual(shown)
  })

  it("shows new numbers once MIN_CHANGE people joined or left", async () => {
    const { settle, MIN_CHANGE } = await import("@/lib/org-reports")
    expect(settle([c(12 + MIN_CHANGE)], [c(12)])).toEqual([c(12 + MIN_CHANGE)])
    expect(settle([c(20 - MIN_CHANGE)], [c(20)])).toEqual([c(20 - MIN_CHANGE)])
  })

  it("drops an area at once when it falls below the minimum, and shows a new area in full", async () => {
    const { settle, MIN_PEOPLE } = await import("@/lib/org-reports")
    expect(settle([c(MIN_PEOPLE - 1)], [c(MIN_PEOPLE)])).toEqual([])
    expect(settle([c(MIN_PEOPLE)], [])).toEqual([c(MIN_PEOPLE)])
  })
})

describe("report terms", () => {
  it("reports stay off until the admin has accepted the terms", async () => {
    const { reportsOn } = await import("@/lib/org-reports")
    // No acceptance: false without ever reaching the feature switch (which would need a database).
    expect(await reportsOn({ id: "o", org_type: "school", reports_terms_accepted_at: null })).toBe(false)
    expect(await reportsOn({ id: "o", org_type: "school" })).toBe(false)
  })
})
