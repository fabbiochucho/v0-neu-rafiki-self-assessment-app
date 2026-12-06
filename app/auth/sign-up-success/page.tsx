import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Heart, Mail, CheckCircle } from "lucide-react"
import { ResendConfirmation } from "@/components/auth/resend-confirmation"

// Shown right after sign-up ("check your email") and again when the person
// clicks the link in that email (Supabase sends them back here with ?code=).
export default async function SignUpSuccessPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const confirmed = !!(await searchParams).code

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-background to-muted">
      <div className="w-full max-w-md">
        <div className="flex flex-col gap-6">
          {/* Logo */}
          <div className="flex items-center justify-center space-x-2 mb-4">
            <div className="brand-mark h-8 w-8 rounded-full bg-primary flex items-center justify-center">
              <Heart className="h-4 w-4 text-primary-foreground" aria-hidden="true" />
            </div>
            <span className="text-xl font-bold text-foreground">NeuRafiki</span>
          </div>

          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-accent/10 flex items-center justify-center">
                {confirmed ? (
                  <CheckCircle className="h-6 w-6 text-accent" aria-hidden="true" />
                ) : (
                  <Mail className="h-6 w-6 text-accent" aria-hidden="true" />
                )}
              </div>
              <CardTitle className="text-2xl">
                <h1>{confirmed ? "Your email is confirmed" : "Check your email"}</h1>
              </CardTitle>
              <CardDescription>
                {confirmed ? "Your account is ready. Sign in to begin." : "We've sent you a link to confirm your email address."}
              </CardDescription>
            </CardHeader>
            <CardContent className="text-center space-y-4">
              {!confirmed && (
                <>
                  <p className="text-sm text-muted-foreground">
                    Open the email and choose the link to activate your account, then sign in. It can take a few minutes
                    to arrive; check your spam folder too.
                  </p>
                  <p className="text-sm text-muted-foreground">
                    If you already have an account with this email, we don&apos;t send a new confirmation. Sign in, or{" "}
                    <Link href="/auth/forgot-password" className="underline">
                      reset your password
                    </Link>
                    .
                  </p>
                  <ResendConfirmation />
                </>
              )}
              <div className="pt-4">
                <Button asChild variant={confirmed ? "default" : "outline"} className="w-full">
                  <Link href="/auth/login">{confirmed ? "Sign in" : "Return to sign in"}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
