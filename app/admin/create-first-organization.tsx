"use client"

import type React from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { createBrowserClient } from "@supabase/ssr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)

/**
 * Shown by app/admin/layout.tsx to a signed-in person who doesn't administer
 * an organisation yet. Without it nobody could create the first one: the
 * layout used to send them away before they reached the organisations page.
 * RLS (scripts/004) already lets a person insert an organisation they admin.
 */
export function CreateFirstOrganization() {
  const router = useRouter()
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("Please sign in again.")
      const { data: created, error: orgError } = await supabase
        .from("organizations")
        .insert({ name: name.trim(), admin_user_id: user.id })
        .select("id")
        .single()
      if (orgError) throw orgError
      // The admin panel checks organization_members.role = 'admin'.
      const { error: memberError } = await supabase
        .from("organization_members")
        .insert({ organization_id: created.id, user_id: user.id, role: "admin" })
      if (memberError) throw memberError
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the organisation.")
      setSaving(false)
    }
  }

  return (
    <main className="container mx-auto max-w-lg px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>
            <h1>Set up your organisation</h1>
          </CardTitle>
          <CardDescription>
            For schools, clinics and employers. You don&apos;t administer an organisation yet. Create one to invite
            members and see group reports.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="org-name">Organisation name</Label>
              <Input id="org-name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving || !name.trim()}>
                {saving ? "Creating…" : "Create organisation"}
              </Button>
              <Button variant="ghost" asChild>
                <a href="/dashboard">Back to dashboard</a>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
