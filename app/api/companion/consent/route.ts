import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { isCompanionConfigured } from "@/lib/entitlements"
import { COMPANION_CONSENT_TYPE, COMPANION_CONSENT_VERSION, companionConsentText, hasCompanionConsent } from "@/lib/companion/consent"

export const dynamic = "force-dynamic"

async function signedIn() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}

/** GET: whether this person has agreed, and the text to show them if not. */
export async function GET() {
  if (!isCompanionConfigured()) return NextResponse.json({ error: "The companion is not enabled on this deployment" }, { status: 404 })
  const { supabase, user } = await signedIn()
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  return NextResponse.json({ consented: await hasCompanionConsent(supabase, user.id), text: companionConsentText() })
}

/** POST { agree: true }: records the consent, with the person's own session so RLS applies. */
export async function POST(request: Request) {
  if (!isCompanionConfigured()) return NextResponse.json({ error: "The companion is not enabled on this deployment" }, { status: 404 })
  const { supabase, user } = await signedIn()
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  if (body.agree !== true) return NextResponse.json({ error: "Choose I agree to use the companion." }, { status: 400 })
  if (await hasCompanionConsent(supabase, user.id)) return NextResponse.json({ consented: true })
  const { error } = await supabase.from("consents").insert({
    user_id: user.id,
    consent_type: COMPANION_CONSENT_TYPE,
    version: COMPANION_CONSENT_VERSION,
    granted_at: new Date().toISOString(),
    is_for_minor: false,
  })
  if (error) {
    console.error("[api/companion/consent] insert failed:", error.message)
    return NextResponse.json({ error: "Couldn't save your choice. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ consented: true })
}

/** DELETE: withdraws the consent. The record is kept, marked as withdrawn. */
export async function DELETE() {
  const { supabase, user } = await signedIn()
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 })
  const { error } = await supabase
    .from("consents")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("consent_type", COMPANION_CONSENT_TYPE)
    .is("revoked_at", null)
  if (error) return NextResponse.json({ error: "Couldn't withdraw consent. Please try again." }, { status: 500 })
  return NextResponse.json({ consented: false })
}
