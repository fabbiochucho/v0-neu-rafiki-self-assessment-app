import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { MIN_PEOPLE, ROUND_TO, reportsOn } from "@/lib/org-reports"

export const dynamic = "force-dynamic"
export const metadata = { title: "Group reports | NeuRafiki" }

/**
 * Group totals for the organisations this person administers. Only the monthly
 * rounded totals exist for an admin to read (scripts/039): there is no way from
 * here to an individual, and no list of who shared.
 */
export default async function OrgReportsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("role", "admin")
  const orgIds = (memberships ?? []).map((m) => m.organization_id)

  // Names and type through the service role, after the admin check above (see app/admin/page.tsx).
  const { data: orgs } = orgIds.length
    ? await createServiceRoleClient().from("organizations").select("id, name, org_type").in("id", orgIds).order("name")
    : { data: [] as { id: string; name: string; org_type: string | null }[] }

  // Snapshots through the person's own session: RLS returns only their organisations' totals.
  const { data: snapshots } = await supabase
    .from("organization_report_snapshots")
    .select("organization_id, period, domain_name, people, low, moderate, high")
    .in("organization_id", orgIds)
    .order("period", { ascending: false })

  const sections = await Promise.all(
    (orgs ?? []).map(async (org) => {
      const mine = (snapshots ?? []).filter((s) => s.organization_id === org.id)
      const period = mine[0]?.period as string | undefined
      return { org, on: await reportsOn(org), period, rows: mine.filter((s) => s.period === period) }
    }),
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Group reports</h1>
        <p className="text-muted-foreground">
          Totals from members who chose to share a summary of a screening. You can&apos;t see who shared, or any one
          person&apos;s result. These are screening indications, not diagnoses: use them to plan support, never to
          work out who someone is.
        </p>
      </div>

      {sections.map(({ org, on, period, rows }) => (
        <Card key={org.id}>
          <CardHeader>
            <CardTitle>
              <h2>{org.name}</h2>
            </CardTitle>
            <CardDescription>
              {!on
                ? "Group reports aren't switched on for this organisation. They are available to schools and clinics; ask the NeuRafiki team."
                : period
                  ? `Totals taken on ${new Date(`${period}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Updated on the 1st of each month.`
                  : "No report yet. The first one is made on the 1st of next month."}
            </CardDescription>
          </CardHeader>
          {on && (
            <CardContent className="space-y-4">
              {rows.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <caption className="sr-only">
                      For each area: about how many people shared, and about how many had a low, moderate or high indication
                    </caption>
                    <thead>
                      <tr className="border-b text-left">
                        <th scope="col" className="py-2 pr-4 font-medium">Area</th>
                        <th scope="col" className="py-2 pr-4 font-medium">People sharing</th>
                        <th scope="col" className="py-2 pr-4 font-medium">Low</th>
                        <th scope="col" className="py-2 pr-4 font-medium">Moderate</th>
                        <th scope="col" className="py-2 pr-4 font-medium">High</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.domain_name} className="border-b">
                          <th scope="row" className="py-2 pr-4 text-left font-normal">{r.domain_name}</th>
                          <td className="py-2 pr-4">about {r.people}</td>
                          <td className="py-2 pr-4">about {r.low}</td>
                          <td className="py-2 pr-4">about {r.moderate}</td>
                          <td className="py-2 pr-4">about {r.high}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                period && <p className="text-sm">Not enough people have shared yet to show any area.</p>
              )}
              <p className="text-sm text-muted-foreground">
                An area appears only when at least {MIN_PEOPLE} people have shared it. Every number is rounded to the
                nearest {ROUND_TO}, so the columns may not add up. Each person counts once per area, by their latest
                shared screening.
              </p>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  )
}
