import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { NEXT_STEPS, summariseFeedback, type FeedbackRow, type NextStep } from "@/lib/ask/feedback"

/** Levels 3-4 of the four-level testing: what people said under answers in the last 90 days. */
export async function AskFeedback({ showNotes }: { showNotes: boolean }) {
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString()
  // ponytail: tallies up to 2,000 rows in memory; move to a SQL count if feedback outgrows that.
  const { data, error } = await createServiceRoleClient()
    .from("kb_feedback")
    .select("was_clear, next_step, next_step_other, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(2000)
  const rows = (data ?? []) as (Pick<FeedbackRow, "was_clear" | "next_step" | "next_step_other"> & { created_at: string })[]
  const s = summariseFeedback(rows)
  const notes = rows.filter((r) => r.next_step_other).slice(0, 20)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Feedback on answers (levels 3 and 4)</CardTitle>
        <CardDescription>
          What people chose under AI answers in the last 90 days. No account or question is stored with it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {error ? (
          <p className="text-muted-foreground">Not available yet (apply migration 035).</p>
        ) : s.total === 0 ? (
          <p className="text-muted-foreground">No feedback yet.</p>
        ) : (
          <>
            <ul className="space-y-1">
              <li className="flex justify-between"><span>Responses</span><span>{s.total}</span></li>
              <li className="flex justify-between"><span>Said the answer was clear</span><span>{s.clear}</span></li>
              <li className="flex justify-between"><span>Said it was not clear</span><span>{s.unclear}</span></li>
            </ul>
            <div>
              <p className="font-medium">What they will do next</p>
              <ul className="space-y-1">
                {(Object.keys(NEXT_STEPS) as NextStep[]).map((k) => (
                  <li key={k} className="flex justify-between"><span>{NEXT_STEPS[k]}</span><span>{s.steps[k]}</span></li>
                ))}
              </ul>
            </div>
            {showNotes && notes.length > 0 && (
              <div>
                <p className="font-medium">Latest comments</p>
                <ul className="list-disc space-y-1 pl-5">
                  {notes.map((n, i) => (
                    <li key={i}>{n.next_step_other}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
