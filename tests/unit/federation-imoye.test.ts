import { describe, expect, it } from "vitest"
import { parseImoyeSummary, scopesWithImoye } from "@/lib/federation/anda"

describe("scopesWithImoye", () => {
  it("adds the permission once, removes it, and leaves the others alone", () => {
    expect(scopesWithImoye(["assessment_sync"], true)).toEqual(["assessment_sync", "imoye_summary"])
    expect(scopesWithImoye(["assessment_sync", "imoye_summary"], true)).toEqual(["assessment_sync", "imoye_summary"])
    expect(scopesWithImoye(["imoye_summary", "assessment_sync"], false)).toEqual(["assessment_sync"])
    expect(scopesWithImoye(null, false)).toEqual([])
  })
})

describe("parseImoyeSummary", () => {
  it("keeps the summary fields and drops everything else", () => {
    const out = parseImoyeSummary({
      product: "anda",
      learners: [
        {
          name: "A",
          reports_30_days: 3,
          last_report: "2026-12-03",
          attendance: { present: 2, late: 1, left_early: 0, absent: 0 },
          working_on: ["Counts to 20", 7],
          mastered: [],
          paused: 1,
          notes: "must not come through",
        },
      ],
    })
    expect(out).toEqual([
      { name: "A", reports_30_days: 3, last_report: "2026-12-03", attendance: { present: 2, late: 1, left_early: 0, absent: 0 }, working_on: ["Counts to 20"], mastered: [], paused: 1 },
    ])
  })

  it("survives a malformed answer", () => {
    expect(parseImoyeSummary(null)).toEqual([])
    expect(parseImoyeSummary({ learners: "x" })).toEqual([])
    expect(parseImoyeSummary({ learners: [{ name: 5 }, { name: "B", reports_30_days: -4, last_report: "<b>" }] })).toEqual([
      { name: "B", reports_30_days: 0, last_report: null, attendance: { present: 0, late: 0, left_early: 0, absent: 0 }, working_on: [], mastered: [], paused: 0 },
    ])
  })
})
