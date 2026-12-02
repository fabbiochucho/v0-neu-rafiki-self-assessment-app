"use client"

import { useActionState, useId } from "react"
import { Button } from "@/components/ui/button"
import { feedbackAction, type FeedbackState } from "@/app/ask/actions"
import { FEEDBACK_NOTE_MAX, NEXT_STEPS } from "@/lib/ask/feedback"

interface Props {
  channel: "web" | "companion"
  kind: string
  language?: string
  sourceKeys: string[]
}

/** Two optional questions under an answer. Works without JavaScript (a plain form and a server action). */
export function AnswerFeedback({ channel, kind, language = "en", sourceKeys }: Props) {
  const id = useId()
  const [state, send, sending] = useActionState<FeedbackState | null, FormData>(feedbackAction, null)
  if (state?.ok) {
    return (
      <p role="status" className="border-t pt-2 text-xs">
        Thank you. Your feedback helps us make answers clearer.
      </p>
    )
  }
  return (
    <form action={send} className="space-y-2 border-t pt-2 text-xs" lang="en" dir="ltr">
      <input type="hidden" name="channel" value={channel} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="language" value={language} />
      <input type="hidden" name="sources" value={sourceKeys.join(",")} />
      <fieldset className="flex flex-wrap items-center gap-3">
        <legend className="float-left mr-3 font-medium">Was this clear?</legend>
        <label className="flex items-center gap-1">
          <input type="radio" name="clear" value="yes" /> Yes
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" name="clear" value="no" /> No
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-next`} className="font-medium">
          What will you do next?
        </label>
        <select id={`${id}-next`} name="next_step" defaultValue="" className="rounded-md border bg-background px-2 py-1">
          <option value="">Choose one</option>
          {Object.entries(NEXT_STEPS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-note`} className="block">
          Anything to add? (optional) Please don&apos;t include names or other details that identify anyone.
        </label>
        <input
          id={`${id}-note`}
          name="note"
          type="text"
          maxLength={FEEDBACK_NOTE_MAX}
          className="mt-1 w-full rounded-md border bg-background px-2 py-1"
        />
      </div>
      <Button type="submit" size="sm" variant="outline" disabled={sending}>
        Send feedback
      </Button>
      {state?.error && (
        <p role="alert" className="text-destructive">
          {state.error}
        </p>
      )}
    </form>
  )
}
