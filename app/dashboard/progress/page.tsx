import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft, Download } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ProgressChart } from "@/components/assessment/progress-chart"
import { informantLabelForRespondentType } from "@/lib/assessment/journey"
import { changeText, loadProfileProgress } from "@/lib/assessment/progress"
import { followUpAllowed } from "@/lib/entitlements"
import { UpgradeNotice } from "@/components/upgrade-notice"

export const metadata = { title: "Progress over time | NeuRafiki" }

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ profile?: string }> }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login?redirect=/dashboard/progress")
  if (!(await followUpAllowed(supabase, user.id))) return <UpgradeNotice feature="Progress over time" />

  const { data: profiles } = await supabase
    .from("user_profiles")
    .select("id, full_name, preferred_name")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })

  const requested = (await searchParams).profile
  const profileId = profiles?.find((p) => p.id === requested)?.id ?? profiles?.[0]?.id
  const loaded = profileId ? await loadProfileProgress(supabase, user.id, profileId) : null
  const screenings = loaded?.screenings ?? []
  const progress = loaded?.progress ?? []
  const domains = progress.map((d) => d.domain)

  const chartData = screenings.map((s) => ({
    date: day(s.completed_at),
    ...Object.fromEntries(s.results.map((r) => [r.domain_name, Math.round(Number(r.percentage_score))])),
  }))

  return (
    <div className="min-h-screen bg-background">
      <main className="container mx-auto px-4 py-8 space-y-6">
        <Link href="/dashboard/reports" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
          Reports
        </Link>
        <div>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight mb-2">Progress over time</h1>
          <p className="text-muted-foreground">
            Compare a profile&apos;s completed screenings. A lower score means fewer indicators were noticed. This is
            screening, not a diagnosis, and a change in score is not proof of a change in the person.
          </p>
        </div>

        {profiles && profiles.length > 1 && (
          <nav aria-label="Profile" className="flex flex-wrap gap-2">
            {profiles.map((p) => (
              <Button key={p.id} asChild size="sm" variant={p.id === profileId ? "default" : "outline"}>
                <Link href={`/dashboard/progress?profile=${p.id}`} aria-current={p.id === profileId ? "page" : undefined}>
                  {p.preferred_name || p.full_name}
                </Link>
              </Button>
            ))}
          </nav>
        )}

        {screenings.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center space-y-4">
              <p>{loaded ? `${loaded.name} has no completed screenings yet.` : "Create a profile and complete a screening to see progress here."}</p>
              <Button asChild>
                <Link href="/assessment/start">Start a screening</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {new Set(screenings.map((s) => s.age_group).filter(Boolean)).size > 1 && (
              <p role="note" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                These screenings used questions for different age groups. Scores from different question sets
                can&apos;t be compared directly, so they are shown but not compared.
              </p>
            )}
            {screenings.length === 1 && (
              <p role="status" className="rounded-md border p-3 text-sm">
                There is one completed screening so far. Complete another later to see how things change.{" "}
                <Link href="/dashboard/followups" className="underline">
                  Set a follow-up reminder
                </Link>
                .
              </p>
            )}

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Change since the previous screening</h2>
                </CardTitle>
                <CardDescription>
                  Compared only with the last screening answered by the same kind of person (for example, a parent
                  with a parent) and using the same age group&apos;s questions. A small change is shown as about the
                  same: less than 5 points, or less than two answers&apos; worth in a short area.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {progress.map((d) => (
                    <li key={d.domain} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                      <span className="font-medium">{d.domain}</span>
                      <span className="text-sm">
                        {changeText(d)}
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Scores by area</h2>
                </CardTitle>
                <CardDescription>Percentage score at each screening, oldest first. The table below has the same numbers.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {screenings.length > 1 && <ProgressChart data={chartData} domains={domains} />}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <caption className="sr-only">Percentage score and indication level for each area at each completed screening</caption>
                    <thead>
                      <tr className="border-b text-left">
                        <th scope="col" className="py-2 pr-4 font-medium">Completed</th>
                        <th scope="col" className="py-2 pr-4 font-medium">Answered by</th>
                        <th scope="col" className="py-2 pr-4 font-medium">Questions for</th>
                        {domains.map((d) => (
                          <th key={d} scope="col" className="py-2 pr-4 font-medium">{d}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {screenings.map((s) => (
                        <tr key={s.id} className="border-b">
                          <th scope="row" className="py-2 pr-4 text-left font-normal">
                            <Link href={`/assessment/${s.id}/results`} className="underline">{day(s.completed_at)}</Link>
                          </th>
                          <td className="py-2 pr-4">{informantLabelForRespondentType(s.respondent_type)}</td>
                          <td className="py-2 pr-4">{s.age_group ?? "Not recorded"}</td>
                          {domains.map((d) => {
                            const r = s.results.find((x) => x.domain_name === d)
                            return (
                              <td key={d} className="py-2 pr-4">
                                {r ? `${Math.round(Number(r.percentage_score))}% (${r.risk_level})` : "Not screened"}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button asChild variant="outline">
                  <a href={`/api/profiles/${profileId}/progress-report`} download>
                    <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                    Download progress report (PDF)
                  </a>
                </Button>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  )
}
