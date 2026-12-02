import type React from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { followUpAllowed } from "@/lib/entitlements"
import { UpgradeNotice } from "@/components/upgrade-notice"

// Follow-up reminders are a Premium feature (lib/constants/subscriptions.ts).
// The page itself is a client component, so the plan is checked here.
export default async function FollowupsLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login?redirect=/dashboard/followups")
  if (!(await followUpAllowed(supabase, user.id))) return <UpgradeNotice feature="Follow-up reminders" />
  return children
}
