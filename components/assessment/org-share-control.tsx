"use client"

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"

interface Props {
  assessmentId: string
  orgId: string
  orgName: string
  shared: boolean
  /** The exact consent wording (lib/org-reports.ts). Not needed where the control only stops sharing. */
  consentText?: string
}

/** Share a screening's summary with an organisation (never pre-ticked), or stop sharing it. */
export function OrgShareControl({ assessmentId, orgId, orgName, shared, consentText }: Props) {
  const router = useRouter()
  const boxId = useId()
  const [ticked, setTicked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (method: "POST" | "DELETE") => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/assessments/${assessmentId}/share`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organization_id: orgId, consent: method === "POST" ? ticked : undefined }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || "Something went wrong. Please try again.")
      setTicked(false)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      {shared ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">A summary is shared with {orgName} as part of its group totals.</p>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => send("DELETE")}>
            Stop sharing
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2">
            <input
              id={boxId}
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={ticked}
              onChange={(e) => setTicked(e.target.checked)}
            />
            <label htmlFor={boxId} className="text-sm">
              {consentText}
            </label>
          </div>
          <Button type="button" size="sm" disabled={busy || !ticked} onClick={() => send("POST")}>
            Share summary with {orgName}
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
