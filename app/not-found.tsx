import Link from "next/link"
import { Button } from "@/components/ui/button"
import { SiteHeader } from "@/components/site-header"

export const metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="container mx-auto max-w-xl px-4 py-24">
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-3 text-muted-foreground">
          There is nothing at this address. The link may be old, or the address may have been typed wrongly.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/">Home page</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/support/resources">Support and resources</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
