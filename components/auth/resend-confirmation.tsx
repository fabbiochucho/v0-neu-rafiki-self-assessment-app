"use client"

import type React from "react"
import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Turnstile, TURNSTILE_SITE_KEY } from "@/components/turnstile"

/** Sends the sign-up confirmation email again. Says the same thing whether or not the email is waiting to be confirmed. */
export function ResendConfirmation() {
  const [email, setEmail] = useState("")
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const { error } = await createClient().auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/sign-up-success`, captchaToken: captchaToken ?? undefined },
    })
    setLoading(false)
    setCaptchaToken(null)
    setCaptchaKey((k) => k + 1)
    // Only rate limits and captcha failures are shown; anything else would reveal who is registered.
    if (error && /rate|seconds|captcha/i.test(error.message)) return setError(error.message)
    setSent(true)
  }

  if (sent) {
    return (
      <p role="status" className="text-sm">
        If that email is waiting to be confirmed, a new link is on its way. Check your inbox and spam folder.
      </p>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-left">
      <Label htmlFor="resend-email">Didn&apos;t get it? Send the link again</Label>
      <Input id="resend-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Turnstile key={captchaKey} onToken={setCaptchaToken} />
      <Button type="submit" variant="outline" className="w-full" disabled={loading || (!!TURNSTILE_SITE_KEY && !captchaToken)}>
        {loading ? "Sending…" : "Resend confirmation email"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}
