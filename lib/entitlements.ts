import { aiProvider } from "@/lib/ai"
import type { SupabaseClient } from "@supabase/supabase-js"

// NeuRafiki's own plan and entitlements. Billing is NeuRafiki-only
// (Flutterwave -> public.subscriptions); ANDA's plan never grants anything here.

export type Plan = "free" | "premium"

/** Companion messages per user per UTC day, by plan. Owner decision (Oct 2026): keep these;
 * review Cloudflare usage after the first month and raise only if the free allowance is unused. */
export const AI_DAILY_LIMIT: Record<Plan, number> = { free: 10, premium: 100 }
/** Minimum gap between companion messages from one user (burst protection). */
export const AI_MIN_INTERVAL_SECONDS = 3

export interface Entitlements {
  assessment: boolean
  ai_companion: boolean
  check_ins: boolean
  follow_up: boolean
}

/**
 * A payment covers one month and never renews by itself, so Premium ends when the paid month
 * (renewal_date) is over. A row with no end date (set by hand) has no end.
 */
export function isPaidUp(sub: { tier?: string | null; status?: string | null; renewal_date?: string | null } | null, now = Date.now()): boolean {
  return sub?.status === "active" && sub.tier === "premium" && (!sub.renewal_date || new Date(sub.renewal_date).getTime() > now)
}

/**
 * Premium while any paid-up plan row exists. Not "the newest row": starting another payment adds a
 * pending row, and that must not take away a month already paid for.
 */
export async function getPlan(supabase: SupabaseClient, userId: string): Promise<Plan> {
  const { data } = await supabase
    .from("subscriptions")
    .select("tier, status, renewal_date")
    .eq("user_id", userId)
    .eq("status", "active")
    .eq("tier", "premium")
  return (data ?? []).some((row) => isPaidUp(row)) ? "premium" : "free"
}

/**
 * Follow-up reminders and progress over time are Premium (lib/constants/subscriptions.ts).
 * Where payments aren't set up (local, preview) there is nothing to buy, so nobody is locked out.
 */
export async function followUpAllowed(supabase: SupabaseClient, userId: string): Promise<boolean> {
  if (!process.env.FLUTTERWAVE_SECRET_KEY) return true
  return entitlementsFor(await getPlan(supabase, userId)).follow_up
}

export function isCompanionConfigured(): boolean {
  return aiProvider() !== null
}

export function entitlementsFor(plan: Plan): Entitlements {
  return {
    assessment: true,
    // Free gets a limited daily allowance (AI_DAILY_LIMIT), so it is still entitled.
    ai_companion: isCompanionConfigured(),
    check_ins: true,
    // Follow-up tracking and reminders are a Premium feature (lib/constants/subscriptions.ts).
    follow_up: plan === "premium",
  }
}
