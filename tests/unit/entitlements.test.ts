import { describe, expect, it } from "vitest"
import { isPaidUp } from "@/lib/entitlements"

describe("isPaidUp", () => {
  const now = Date.parse("2026-12-02T12:00:00Z")
  const sub = (renewal_date: string | null, status = "active", tier = "premium") => ({ tier, status, renewal_date })
  it("is Premium only while the paid month lasts", () => {
    expect(isPaidUp(sub("2026-12-20T00:00:00Z"), now)).toBe(true)
    expect(isPaidUp(sub("2026-12-01T00:00:00Z"), now)).toBe(false)
    expect(isPaidUp(sub(null), now)).toBe(true)
    expect(isPaidUp(sub("2026-12-20T00:00:00Z", "pending"), now)).toBe(false)
    expect(isPaidUp(sub("2026-12-20T00:00:00Z", "active", "free"), now)).toBe(false)
    expect(isPaidUp(null, now)).toBe(false)
  })
})
