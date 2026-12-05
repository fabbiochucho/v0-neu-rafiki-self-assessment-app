"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { IMOYE_CONSENT_TYPE, IMOYE_CONSENT_VERSION } from "@/lib/federation/anda"

// Switches the IMOYE summary on or off for the signed-in person. On adds a dated consent
// row (only while ANDA is linked); anything other than "yes" revokes it. Rows are never deleted.
export async function setImoyeSummary(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return
  const mine = () => supabase.from("consents").select("id").eq("user_id", user.id).eq("consent_type", IMOYE_CONSENT_TYPE).is("revoked_at", null)

  if (formData.get("show") === "yes") {
    const { data: link } = await supabase
      .from("linked_accounts")
      .select("id")
      .eq("local_user_id", user.id)
      .eq("remote_app", "alliance")
      .eq("status", "active")
      .limit(1)
    const { data: already } = await mine().eq("version", IMOYE_CONSENT_VERSION).limit(1)
    if (link?.length && !already?.length) {
      const { error } = await supabase.from("consents").insert({
        user_id: user.id,
        consent_type: IMOYE_CONSENT_TYPE,
        version: IMOYE_CONSENT_VERSION,
        granted_at: new Date().toISOString(),
        is_for_minor: false,
      })
      if (error) console.error("IMOYE summary not switched on:", error.message)
    }
  } else {
    const { error } = await supabase
      .from("consents")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("consent_type", IMOYE_CONSENT_TYPE)
      .is("revoked_at", null)
    if (error) console.error("IMOYE summary not switched off:", error.message)
  }
  revalidatePath("/dashboard/connections")
}
