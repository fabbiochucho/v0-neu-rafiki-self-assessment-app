import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SiteFooter } from "@/components/site-footer"
import { SUBSCRIPTION_TIERS, type SubscriptionTierKey } from "@/lib/constants/subscriptions"
import { ArrowLeft, Check, Heart } from "lucide-react"

export const metadata = {
  title: "Pricing - NeuRafiki",
  description: "What is free on NeuRafiki and what the Premium plan adds.",
}

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="brand-mark h-8 w-8 rounded-full bg-primary flex items-center justify-center">
              <Heart className="h-4 w-4 text-primary-foreground" aria-hidden="true" />
            </div>
            <span className="text-xl font-bold text-foreground">NeuRafiki</span>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/">
              <ArrowLeft className="h-4 w-4 mr-2" aria-hidden="true" />
              Back
            </Link>
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-10 max-w-3xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold mb-2">Pricing</h1>
          <p className="text-muted-foreground">
            Screening is free. Premium adds follow-ups and progress over time.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {(Object.keys(SUBSCRIPTION_TIERS) as SubscriptionTierKey[]).map((tier) => {
            const plan = SUBSCRIPTION_TIERS[tier]
            return (
              <Card key={tier}>
                <CardHeader>
                  <CardTitle>
                    <h2>{plan.name}</h2>
                  </CardTitle>
                  <CardDescription>{plan.price ? `US$${plan.price} for one ${plan.period}` : "No charge"}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )
          })}
        </div>

        <p className="text-sm text-muted-foreground">
          Each Premium payment covers one month. Nothing renews automatically and your card or mobile-money details
          are never stored, so to continue you pay again. Refunds: see our{" "}
          <Link href="/terms" className="underline">
            terms
          </Link>
          .
        </p>

        <Button asChild>
          <Link href="/auth/sign-up">Start a free screening</Link>
        </Button>
      </main>
      <SiteFooter />
    </div>
  )
}
