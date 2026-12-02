// Feedback under an AI answer: the hooks for level 3 (was it understood?) and level 4 (what happened next?)
// of the four-level testing (spec 3.6). The studies themselves are run by people, with consent forms and
// clinician oversight; this only collects two answers. Pure: no network, no database.
// Stored without the question, the answer text or the account, so a row can't be tied back to a person.
import { isLang, type Lang } from "@/lib/ask/core"

export const NEXT_STEPS = {
  book_appointment: "Book an appointment with a professional",
  talk_school: "Talk to a teacher or the school",
  talk_family: "Talk it over with family",
  read_more: "Read more first",
  nothing: "Nothing for now",
  other: "Something else",
} as const
export type NextStep = keyof typeof NEXT_STEPS

export const FEEDBACK_KINDS = ["approved", "general", "no_answer"] as const
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]
/** Feedback is asked under answers and "no approved answer" replies, never under a crisis reply. */
export const wantsFeedback = (kind: unknown): kind is FeedbackKind => FEEDBACK_KINDS.includes(kind as FeedbackKind)

export const FEEDBACK_NOTE_MAX = 300

export interface FeedbackRow {
  channel: "web" | "companion"
  reply_kind: FeedbackKind
  language: Lang
  source_keys: string[]
  was_clear: boolean | null
  next_step: NextStep | null
  next_step_other: string | null
}

const one = (v: unknown) => (typeof v === "string" ? v : "")

export function validateFeedback(input: {
  channel: unknown
  kind: unknown
  language: unknown
  sources: unknown
  clear: unknown
  next_step: unknown
  note: unknown
}): { ok: true; row: FeedbackRow } | { ok: false; error: string } {
  if (input.channel !== "web" && input.channel !== "companion") return { ok: false, error: "Unknown channel." }
  if (!wantsFeedback(input.kind)) return { ok: false, error: "Feedback isn't collected for this reply." }
  const clear = input.clear === "yes" ? true : input.clear === "no" ? false : null
  const step = one(input.next_step)
  const next_step = step in NEXT_STEPS ? (step as NextStep) : null
  if (clear === null && !next_step) return { ok: false, error: "Choose an answer to at least one question." }
  const note = one(input.note).trim().slice(0, FEEDBACK_NOTE_MAX)
  // Source keys come back from the browser, so only short, plain keys are kept.
  const source_keys = one(input.sources)
    .split(",")
    .map((k) => k.trim())
    .filter((k) => /^[a-z0-9-]{1,80}$/.test(k))
    .slice(0, 10)
  return {
    ok: true,
    row: {
      channel: input.channel,
      reply_kind: input.kind,
      language: isLang(input.language) ? input.language : "en",
      source_keys,
      was_clear: clear,
      next_step,
      next_step_other: note || null,
    },
  }
}

/** Counts for /staff/health. */
export function summariseFeedback(rows: Pick<FeedbackRow, "was_clear" | "next_step">[]) {
  const steps = Object.fromEntries(Object.keys(NEXT_STEPS).map((k) => [k, 0])) as Record<NextStep, number>
  let clear = 0
  let unclear = 0
  for (const r of rows) {
    if (r.was_clear === true) clear++
    if (r.was_clear === false) unclear++
    if (r.next_step) steps[r.next_step]++
  }
  return { total: rows.length, clear, unclear, steps }
}
