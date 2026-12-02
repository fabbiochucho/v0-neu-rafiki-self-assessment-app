import { describe, it, expect } from "vitest"
import { isReminderDue, nextFollowupDate } from "@/lib/assessment/followups"

describe("nextFollowupDate", () => {
  it("adds a week, a month, three months or six months", () => {
    expect(nextFollowupDate("weekly", "2026-12-28")).toBe("2027-01-04")
    expect(nextFollowupDate("monthly", "2026-12-02")).toBe("2027-01-02")
    expect(nextFollowupDate("quarterly", "2026-12-02")).toBe("2027-03-02")
    expect(nextFollowupDate("biannual", "2026-12-02")).toBe("2027-06-02")
  })

  it("stays in the target month when it is shorter", () => {
    expect(nextFollowupDate("monthly", "2027-01-31")).toBe("2027-02-28")
  })
})

describe("isReminderDue", () => {
  it("is due when no reminder has ever been sent", () => {
    expect(isReminderDue({ last_reminder_sent_at: null }, "2026-07-26")).toBe(true)
  })

  it("is not due when already reminded today", () => {
    expect(isReminderDue({ last_reminder_sent_at: "2026-07-26T08:00:00.000Z" }, "2026-07-26")).toBe(false)
  })

  it("is due again the day after the last reminder", () => {
    expect(isReminderDue({ last_reminder_sent_at: "2026-07-25T08:00:00.000Z" }, "2026-07-26")).toBe(true)
  })
})
