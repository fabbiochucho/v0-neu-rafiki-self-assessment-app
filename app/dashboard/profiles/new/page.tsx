import { KenteStrip } from "@/components/afro/kente-strip"
import { Brand } from "@/components/brand"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { ProfileForm } from "@/components/profiles/profile-form"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default async function NewProfilePage() {
  const supabase = await createClient()

  const { data, error } = await supabase.auth.getUser()
  if (error || !data?.user) {
    redirect("/auth/login")
  }

  // Check profile limit
  const { data: existingProfiles } = await supabase.from("user_profiles").select("id").eq("user_id", data.user.id)

  if (existingProfiles && existingProfiles.length >= 5) {
    redirect("/dashboard/profiles?error=limit_reached")
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-background">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/dashboard/profiles">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Profiles
              </Button>
            </Link>
            <div className="flex items-center space-x-2">
              <Brand />
            </div>
          </div>
        </div>
        <KenteStrip height={6} />
      </header>

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="mb-8">
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight mb-2">Create new profile</h1>
          <p className="text-muted-foreground">
            Add a new profile for assessment. This could be for yourself, a family member, or a student.
          </p>
        </div>

        <ProfileForm userId={data.user.id} />
      </div>
    </div>
  )
}
