import Link from "next/link"
import { redirect } from "next/navigation"
import { Download, FileText, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export const dynamic = "force-dynamic"

/**
 * Organisation admin home: the organisations this person administers and what
 * they can do with each. It shows membership only. Screening answers and
 * results belong to each member's own account and are never shown here; the
 * earlier analytics and reports pages claimed to, but queried columns that
 * don't exist and are removed until that sharing is designed (with consent).
 */
export default async function AdminDashboard() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login")

  // The layout has already checked there is an admin membership; scope everything to those organisations.
  const { data: memberships } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("role", "admin")
  const orgIds = (memberships ?? []).map((m) => m.organization_id)

  // Service role after the check above: an admin who isn't the organisation's first admin can't read it under RLS.
  const service = createServiceRoleClient()
  const [{ data: orgs }, { data: members }] = orgIds.length
    ? await Promise.all([
        service.from("organizations").select("id, name, admin_user_id, max_profiles, closing_at").in("id", orgIds).order("name"),
        service.from("organization_members").select("organization_id").in("organization_id", orgIds),
      ])
    : [{ data: [] }, { data: [] }]
  const memberCount = (id: string) => (members ?? []).filter((m) => m.organization_id === id).length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Your organisations</h1>
        <p className="text-muted-foreground">
          Manage who belongs to your organisation. Assessment answers and results stay in each member&apos;s own
          account; you can&apos;t see them here.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {(orgs ?? []).map((org) => (
          <Card key={org.id}>
            <CardHeader>
              <CardTitle>
                <h2>{org.name}</h2>
              </CardTitle>
              <CardDescription>
                {memberCount(org.id)} {memberCount(org.id) === 1 ? "member" : "members"}
                {org.closing_at && ` · closes on ${new Date(org.closing_at).toLocaleDateString("en-GB")}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href={`/admin/organizations/${org.id}/members`}>
                  <Users className="mr-2 h-4 w-4" aria-hidden="true" />
                  Members
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/admin/enrollment?org=${org.id}`}>
                  <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                  Add many members
                </Link>
              </Button>
              {org.admin_user_id === user.id && (
                <Button asChild size="sm" variant="outline">
                  <a href={`/api/organizations/${org.id}/export`} download>
                    <Download className="mr-2 h-4 w-4" aria-hidden="true" />
                    Download organisation data
                  </a>
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="text-sm text-muted-foreground">
        To hand over or close an organisation, go to your <Link href="/account" className="underline">account page</Link>.
      </p>
    </div>
  )
}
