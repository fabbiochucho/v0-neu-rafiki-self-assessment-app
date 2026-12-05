import { beforeAll, describe, expect, it } from "vitest"
import { readStaffMsg, staffMsg } from "@/lib/staff/flash"

beforeAll(() => {
  process.env.SUPABASE_SERVICE_ROLE_KEY = "unit-test-key"
})

describe("staff status message", () => {
  it("shows a message this server signed, dots and all", () => {
    const value = decodeURIComponent(staffMsg("Refund of 4.99 USD requested. They have been emailed."))
    expect(readStaffMsg(value)).toBe("Refund of 4.99 USD requested. They have been emailed.")
  })

  it("ignores words nobody signed, changed words and a borrowed signature", () => {
    const value = decodeURIComponent(staffMsg("Saved."))
    const sig = value.slice(value.lastIndexOf(".") + 1)
    expect(readStaffMsg("Call 0800 now")).toBeNull()
    expect(readStaffMsg("Call 0800 now.")).toBeNull()
    expect(readStaffMsg(`Call 0800 now.${sig}`)).toBeNull()
    expect(readStaffMsg(value.replace("Saved", "Paid"))).toBeNull()
    expect(readStaffMsg("")).toBeNull()
    expect(readStaffMsg(undefined)).toBeNull()
  })

  it("shows nothing at all when the server has no key", () => {
    const value = decodeURIComponent(staffMsg("Saved."))
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    expect(readStaffMsg(value)).toBeNull()
    expect(readStaffMsg(decodeURIComponent(staffMsg("Saved.")))).toBeNull()
    process.env.SUPABASE_SERVICE_ROLE_KEY = "unit-test-key"
  })
})
