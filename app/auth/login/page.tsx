"use client"

import type React from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import { Heart } from "lucide-react"
import { Turnstile, TURNSTILE_SITE_KEY } from "@/components/turnstile"

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  // Supports being sent here as /auth/login?redirect=/connect?token=... (see
  // app/connect/page.tsx, which redirects here first if the user isn't
  // logged in yet) as well as plain logins, which fall back to /dashboard.
  // Same-origin paths only, so ?redirect= can't bounce people to another site.
  const requested = searchParams.get("redirect")
  const redirectTo = requested && /^\/(?![/\\])/.test(requested) ? requested : "/dashboard"

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    try {
      console.log("[v0] Login attempt with email:", email)

      const supabase = createClient()

      const { error, data } = await supabase.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken: captchaToken ?? undefined },
      })

      if (error) {
        setCaptchaToken(null)
        setCaptchaKey((k) => k + 1)
        throw new Error(error.message || "Authentication failed")
      }

      console.log("[v0] Supabase login successful")

      // If sign-up happened while email confirmation was pending, the
      // account_terms consent recorded there couldn't be inserted yet (no
      // session = no auth.uid() for the RLS check). Now that we have a real
      // session, record it if it's still outstanding.
      if (typeof window !== "undefined" && data.user) {
        const pending = localStorage.getItem("pending_consent")
        if (pending) {
          try {
            const { consent_type, version } = JSON.parse(pending)
            const { error: consentError } = await supabase.from("consents").insert({
              user_id: data.user.id,
              consent_type,
              version,
              granted_at: new Date().toISOString(),
              is_for_minor: false,
            })
            if (!consentError) {
              localStorage.removeItem("pending_consent")
            }
          } catch (consentErr) {
            console.error("[consent] Failed to record pending consent on login:", consentErr)
          }
        }
      }

      console.log("[v0] Login successful, redirecting to", redirectTo)
      router.push(redirectTo)
    } catch (error: unknown) {
      console.error("[v0] Login error:", error)
      let errorMessage = "An error occurred during login"

      if (error instanceof Error) {
        errorMessage = error.message
      }

      setError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-b from-background to-muted">
      <div className="w-full max-w-md">
        <div className="flex flex-col gap-6">
          {/* Logo */}
          <div className="flex items-center justify-center space-x-2 mb-2">
            <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center">
              <Heart className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-xl font-bold text-foreground">NeuRafiki</span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl text-center"><h1>Welcome Back</h1></CardTitle>
              <CardDescription className="text-center">Sign in to continue your journey</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin}>
                <div className="flex flex-col gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="your@email.com"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      type="password"
                      placeholder="Enter your password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <Link href="/auth/forgot-password" className="text-sm text-primary underline underline-offset-2">
                      Forgot your password?
                    </Link>
                  </div>
                  {error && /confirm/i.test(error) && (
                    <p className="text-sm">
                      <Link href="/auth/sign-up-success" className="underline">
                        Send the confirmation email again
                      </Link>
                    </p>
                  )}
                  {error && (
                    <div className="p-3 text-sm text-destructive bg-destructive/10 border border-destructive/20 rounded-md">
                      {error}
                    </div>
                  )}
                  <Turnstile key={captchaKey} onToken={setCaptchaToken} />
                  <Button type="submit" className="w-full mt-2" disabled={isLoading || (!!TURNSTILE_SITE_KEY && !captchaToken)}>
                    {isLoading ? "Signing in..." : "Sign In"}
                  </Button>
                </div>
                <div className="mt-6 text-center text-sm">
                  Don&apos;t have an account?{" "}
                  <Link href="/auth/sign-up" className="text-primary hover:underline font-medium">
                    Sign up
                  </Link>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
