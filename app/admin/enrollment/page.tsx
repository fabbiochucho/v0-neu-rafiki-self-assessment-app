import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { EnrollmentForm } from "./enrollment-form"

export const dynamic = "force-dynamic"
export const metadata = { title: "Bulk enrollment" }

/** Loads the organisations this person administers, so the form offers them by name instead of asking for an ID. */
export default async function BulkEnrollmentPage({ searchParams }: { searchParams: Promise<{ org?: string }> }) {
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
  // Service role after the check above, as on the admin home: a second admin can't read the organisation under RLS.
  const { data: orgs } = orgIds.length
    ? await createServiceRoleClient().from("organizations").select("id, name").in("id", orgIds).order("name")
    : { data: [] }
  const list = orgs ?? []
  const asked = (await searchParams).org
  const initial = list.find((o) => o.id === asked)?.id ?? list[0]?.id ?? ""

  return <EnrollmentForm orgs={list} initial={initial} />
}
