import { describe, it, expect } from "vitest"
import { FEEDBACK_NOTE_MAX, NEXT_STEPS, summariseFeedback, validateFeedback, wantsFeedback } from "@/lib/ask/feedback"

const base = { channel: "web", kind: "approved", language: "fr", sources: "nr-autism-what-is,nr-adhd-diagnosis", clear: "yes", next_step: "book_appointment", note: "" }

describe("answer feedback (levels 3-4 hooks)", () => {
  it("keeps the two answers and nothing that identifies a person or a question", () => {
    const v = validateFeedback(base)
    expect(v).toEqual({
      ok: true,
      row: {
        channel: "web",
        reply_kind: "approved",
        language: "fr",
        source_keys: ["nr-autism-what-is", "nr-adhd-diagnosis"],
        was_clear: true,
        next_step: "book_appointment",
        next_step_other: null,
      },
    })
    if (v.ok) expect(Object.keys(v.row)).not.toContain("user_id")
  })

  it("needs at least one of the two answers", () => {
    expect(validateFeedback({ ...base, clear: null, next_step: "" })).toMatchObject({ ok: false })
    expect(validateFeedback({ ...base, clear: "no", next_step: "" })).toMatchObject({ ok: true, row: { was_clear: false, next_step: null } })
    expect(validateFeedback({ ...base, clear: null, next_step: "nothing" })).toMatchObject({ ok: true, row: { was_clear: null } })
  })

  it("rejects unknown channels, reply kinds and next steps", () => {
    expect(validateFeedback({ ...base, channel: "telegram" })).toMatchObject({ ok: false })
    expect(validateFeedback({ ...base, kind: "crisis" })).toMatchObject({ ok: false })
    expect(validateFeedback({ ...base, clear: null, next_step: "buy_medicine" })).toMatchObject({ ok: false })
  })

  it("never asks for feedback under a crisis or refused reply", () => {
    expect(wantsFeedback("crisis")).toBe(false)
    expect(wantsFeedback("refused")).toBe(false)
    expect(wantsFeedback("no_answer")).toBe(true)
  })

  it("cleans what the browser sends back", () => {
    const v = validateFeedback({ ...base, language: "xx", sources: "ok-key, DROP TABLE,<script>", note: ` ${"a".repeat(500)} ` })
    expect(v.ok && v.row.language).toBe("en")
    expect(v.ok && v.row.source_keys).toEqual(["ok-key"])
    expect(v.ok && v.row.next_step_other?.length).toBe(FEEDBACK_NOTE_MAX)
  })

  it("summarises for the staff page", () => {
    const s = summariseFeedback([
      { was_clear: true, next_step: "book_appointment" },
      { was_clear: false, next_step: null },
      { was_clear: null, next_step: "book_appointment" },
    ])
    expect(s).toMatchObject({ total: 3, clear: 1, unclear: 1 })
    expect(s.steps.book_appointment).toBe(2)
    expect(Object.keys(s.steps)).toEqual(Object.keys(NEXT_STEPS))
  })
})
