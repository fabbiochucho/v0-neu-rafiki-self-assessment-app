"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"

/** Withdraw the AI companion consent. Agreeing again happens where the companion is opened. */
export function CompanionConsent({ consented }: { consented: boolean }) {
  const [on, setOn] = useState(consented)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function withdraw() {
    setBusy(true)
    setError(null)
    const res = await fetch("/api/companion/consent", { method: "DELETE" })
    setBusy(false)
    if (!res.ok) return setError("Couldn't withdraw consent. Please try again.")
    setOn(false)
  }

  return (
    <div className="space-y-2 text-sm">
      <p role="status">
        {on
          ? "You have agreed to use the AI companion."
          : "You haven't agreed to use the AI companion. It will ask you before first use."}
      </p>
      {on && (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={withdraw}>
          Withdraw consent
        </Button>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
