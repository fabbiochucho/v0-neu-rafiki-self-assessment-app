import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

/** Shown in place of a Premium feature to someone on the free plan. Screening itself is always free. */
export function UpgradeNotice({ feature }: { feature: string }) {
  return (
    <main className="container mx-auto max-w-lg px-4 py-12 space-y-4">
      <Link href="/dashboard" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
        Dashboard
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>{feature} is part of Premium</h1>
          </CardTitle>
          <CardDescription>
            Assessment and your results stay free. Premium adds follow-up reminders and progress over time. It is paid
            one month at a time and never renews automatically.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/dashboard/subscription">See Premium</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard/reports">Back to reports</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
