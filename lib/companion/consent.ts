// Consent for the AI companion: asked before first use, checked on the server for every
// message, and withdrawn on the Account page. Server only (reads which provider is set up).
import type { SupabaseClient } from "@supabase/supabase-js"
import { PROVIDERS, aiProvider, type AiProviderId } from "@/lib/ai"

export const COMPANION_CONSENT_TYPE = "ai_companion"
// Bump when the text below changes in meaning: people are then asked again.
export const COMPANION_CONSENT_VERSION = "1.0"

/** What the person agrees to, one sentence per item. Shown as it is; the version above is what is stored. */
export function companionConsentText(provider: AiProviderId | null = aiProvider()): string[] {
  const p = PROVIDERS[provider ?? "cloudflare"]
  return [
    `What you type is sent to ${p.recipient}.`,
    "During a screening it is also sent the wording of the current question and its answer options, never your answer.",
    "On the results page it is also told each area's level (low, moderate or high), so it can explain it. This includes the levels for a child you have screened. It never receives your answers or percentage scores.",
    p.storage,
    "It is an AI, not a person, and it doesn't give a diagnosis. Please don't type names or other details that identify anyone.",
    "You can withdraw this consent at any time on your Account page.",
  ]
}

/** True when this person has agreed to the current version and hasn't withdrawn. Uses their own session (RLS). */
export async function hasCompanionConsent(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from("consents")
    .select("id")
    .eq("user_id", userId)
    .eq("consent_type", COMPANION_CONSENT_TYPE)
    .eq("version", COMPANION_CONSENT_VERSION)
    .is("revoked_at", null)
    .limit(1)
  return !!data?.length
}
