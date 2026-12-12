// NeuRafiki subscription tiers. Matches the existing CHECK constraint on
// auth.users.subscription_tier / organizations.subscription_tier
// ('free', 'premium' only) from scripts/004_expand_institutional_schema.sql.

export const SUBSCRIPTION_TIERS = {
  free: {
    name: "Free",
    price: 0,
    period: null as string | null,
    // Keep these lists true to what the code gates (lib/entitlements.ts): they are shown before payment.
    features: ["Full assessment across all six areas", "Results with next steps, and a PDF report", "Up to 5 profiles"],
  },
  premium: {
    name: "Premium",
    price: 4.99,
    period: "month",
    features: ["Everything in Free", "Follow-up schedules and reminder emails", "Progress over time, with a PDF"],
  },
} as const

export type SubscriptionTierKey = keyof typeof SUBSCRIPTION_TIERS
