"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { answerInvitation, leaveOrganisation } from "@/lib/organizations"

async function signedIn() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
}

/** Accept or decline an invitation sent to the signed-in person's own email. */
export async function answerInvitationAction(form: FormData) {
  const user = await signedIn()
  const answer = form.get("answer")
  // Anything else does nothing: a missing answer must never count as a "no".
  if (!user || (answer !== "accept" && answer !== "decline")) return
  await answerInvitation(createServiceRoleClient(), user, String(form.get("id") ?? ""), answer === "accept")
  revalidatePath("/account")
}

/** Leave an organisation. What the person shared with it is removed with the membership. */
export async function leaveOrganisationAction(form: FormData) {
  const user = await signedIn()
  if (!user) return
  await leaveOrganisation(createServiceRoleClient(), user.id, String(form.get("org") ?? ""))
  revalidatePath("/account")
}
