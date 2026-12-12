"use client"

import { useEffect } from "react"
import Link from "next/link"
import * as Sentry from "@sentry/nextjs"
import { Button } from "@/components/ui/button"

// A page failed to load or render. The rest of the site (header strip, footer) stays; only the
// page's own area is replaced. Errors in the root layout itself still go to global-error.tsx.
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <main className="container mx-auto max-w-xl px-4 py-24">
      <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-3 text-muted-foreground">
        This page could not be shown. Your saved answers and results are not affected. Try again, or go back to the
        home page.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Button asChild variant="outline">
          <Link href="/">Home page</Link>
        </Button>
      </div>
    </main>
  )
}
