import type React from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { ADMIN_PANEL_ROLES } from "@/lib/auth/roles"
import { AdminSidebarNav } from "./admin-sidebar-nav"

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login")
  }

  // Ground truth for roles is organization_members.role (see
  // scripts/004_expand_institutional_schema.sql / lib/auth/roles.ts). A user
  // may administer more than one organization; they only need an 'admin'
  // role on at least one to reach this panel.
  const { data: adminMemberships } = await supabase
    .from("organization_members")
    .select("id")
    .eq("user_id", user.id)
    .in("role", ADMIN_PANEL_ROLES)
    .limit(1)

  // Organisations are created by NeuRafiki staff only (/staff/users, scripts/036).
  // Say so here instead of silently sending the person to the home page.
  if (!adminMemberships || adminMemberships.length === 0) {
    return (
      <main className="container mx-auto max-w-lg px-4 py-12 space-y-4">
        <h1 className="text-2xl font-bold">Organisation admin</h1>
        <p className="text-muted-foreground">
          You don&apos;t administer an organisation. Organisation accounts for schools, clinics and employers are set
          up by the NeuRafiki team. To ask for one, use the contact details on the privacy page.
        </p>
        <p>
          <a href="/dashboard" className="underline">
            Back to dashboard
          </a>
        </p>
      </main>
    )
  }

  return (
    <div className="flex flex-col bg-background md:h-dvh md:flex-row">
      {/* Menu: a row above the page on a phone, a side column from tablet width up */}
      <aside className="border-b border-border bg-card md:w-64 md:border-b-0 md:border-r">
        <div className="p-4 md:p-6">
          <h2 className="text-lg font-bold">NeuRafiki Admin</h2>
        </div>
        <AdminSidebarNav />
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:overflow-auto">
        <div className="p-4 md:p-8">{children}</div>
      </main>
    </div>
  )
}
