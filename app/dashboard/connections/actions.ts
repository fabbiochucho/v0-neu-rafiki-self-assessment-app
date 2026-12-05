"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { scopesWithImoye } from "@/lib/federation/anda"

// Switches the IMOYE summary on or off for the person's own active ANDA link.
// Anything other than "yes" switches it off.
export async function setImoyeSummary(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return
  const { data: link } = await supabase
    .from("linked_accounts")
    .select("id, scopes")
    .eq("local_user_id", user.id)
    .eq("remote_app", "alliance")
    .eq("status", "active")
    .maybeSingle()
  if (!link) return
  const { error } = await supabase
    .from("linked_accounts")
    .update({ scopes: scopesWithImoye(link.scopes, formData.get("show") === "yes") })
    .eq("id", link.id)
    .eq("local_user_id", user.id)
  if (error) console.error("IMOYE summary switch not saved:", error.message)
  revalidatePath("/dashboard/connections")
}
