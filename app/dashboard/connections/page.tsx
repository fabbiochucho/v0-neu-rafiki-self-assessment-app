import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { isFederationEnabled, getSiblingAppUrl } from "@/lib/federation/config"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Heart, ArrowLeft } from "lucide-react"
import { ConnectionsManager } from "./connections-manager"
import { IMOYE_CONSENT_TYPE, IMOYE_CONSENT_VERSION, fetchAndaImoye } from "@/lib/federation/anda"
import { setImoyeSummary } from "./actions"

/**
 * Lists the current user's linked Alliance account(s) and lets them manage
 * per-profile federation_sync consent -- the separate, explicit gate that
 * decides whether a given profile's assessment results may actually be
 * shared with a linked Alliance account (see
 * app/api/federation/assessment-results/route.ts).
 */
export default async function ConnectionsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/dashboard/connections")
  }

  const federationEnabled = isFederationEnabled()

  const [{ data: linkedAccounts }, { data: profiles }, { data: consents }] = federationEnabled
    ? await Promise.all([
        supabase
          .from("linked_accounts")
          .select("*")
          .eq("local_user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("user_profiles")
          .select("id, full_name, preferred_name")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("consents")
          .select("profile_id, consent_type, version")
          .eq("user_id", user.id)
          .in("consent_type", ["federation_sync", IMOYE_CONSENT_TYPE])
          .is("revoked_at", null),
      ])
    : [{ data: null }, { data: null }, { data: null }]

  const consentedProfileIds = new Set((consents || []).filter((c) => c.consent_type === "federation_sync").map((c) => c.profile_id))
  const hasAssessmentSyncLink = (linkedAccounts || []).some(
    (la) => la.status === "active" && la.scopes?.includes("assessment_sync"),
  )

  // IMOYE, the daily-learning phone app on ANDA accounts: a short summary for
  // learners whose ANDA record is this person's, fetched now and not stored.
  // Nothing is asked of ANDA until the person switches it on below.
  const andaLink = (linkedAccounts || []).find((la) => la.status === "active" && la.remote_app === "alliance")
  const imoyeOn = (consents || []).some((c) => c.consent_type === IMOYE_CONSENT_TYPE && c.version === IMOYE_CONSENT_VERSION)
  const imoye = andaLink && imoyeOn ? await fetchAndaImoye({ localUserId: user.id, remoteUserId: andaLink.remote_user_id }) : []
  const andaUrl = getSiblingAppUrl()
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center space-x-4">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Dashboard
              </Button>
            </Link>
            <div className="flex items-center space-x-2">
              <div className="brand-mark h-8 w-8 rounded-full bg-primary flex items-center justify-center">
                <Heart className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="text-xl font-bold text-foreground">NeuRafiki</span>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Connections</h1>
          <p className="text-muted-foreground">
            Optionally link your Alliance account so your assessment results can be shared into an Alliance IEP
            learner profile -- nothing is shared automatically, and you can disconnect at any time.
          </p>
        </div>

        {!federationEnabled ? (
          <Card>
            <CardHeader>
              <CardTitle>Cross-app connections are not available</CardTitle>
              <CardDescription>
                This deployment does not have Alliance federation configured. Nothing here affects your existing
                assessment data.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <ConnectionsManager
            linkedAccounts={linkedAccounts || []}
            profiles={(profiles || []).map((p) => ({
              id: p.id,
              name: p.preferred_name || p.full_name,
              hasFederationSyncConsent: consentedProfileIds.has(p.id),
            }))}
            hasAssessmentSyncLink={hasAssessmentSyncLink}
            siblingAppUrl={getSiblingAppUrl()}
          />
        )}

        {andaLink ? (
          <section aria-labelledby="imoye-heading" className="mt-8 space-y-4">
            <div>
              <h2 id="imoye-heading" className="text-2xl font-bold">Daily learning (ÌMÒYE)</h2>
              <p className="text-muted-foreground">
                If you use the ÌMÒYE app on your ANDA account, this page can show a short summary from it: how many
                daily reports, attendance and learning targets for each learner. When it is switched on, NeuRafiki
                asks ANDA for it each time you open this page. NeuRafiki does not keep it, and it is not used in
                screenings or by the AI companion.
              </p>
            </div>
            <form action={setImoyeSummary}>
              <input type="hidden" name="show" value={imoyeOn ? "no" : "yes"} />
              <Button type="submit" variant={imoyeOn ? "outline" : "default"}>
                {imoyeOn ? "Stop showing my ÌMÒYE summary" : "Show my ÌMÒYE summary here"}
              </Button>
            </form>
            {imoyeOn && !imoye.length ? <p>ANDA has no ÌMÒYE summary to show for this account right now.</p> : null}
            {imoye.map((l, i) => (
              <Card key={i}>
                <CardHeader>
                  <CardTitle>{l.name}</CardTitle>
                  <CardDescription>
                    {l.reports_30_days
                      ? `${l.reports_30_days} daily report${l.reports_30_days === 1 ? "" : "s"} in the last 30 days${l.last_report ? `, the latest on ${day(l.last_report)}` : ""}.`
                      : "No daily reports in the last 30 days."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {l.reports_30_days ? (
                    <p>
                      Attendance: {l.attendance.present} present, {l.attendance.late} late, {l.attendance.left_early} left
                      early, {l.attendance.absent} absent.
                    </p>
                  ) : null}
                  {l.working_on.length ? (
                    <div>
                      <h3 className="font-semibold">Working on</h3>
                      <ul className="list-disc pl-6">
                        {l.working_on.map((t, n) => (
                          <li key={n}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {l.mastered.length ? (
                    <div>
                      <h3 className="font-semibold">Mastered</h3>
                      <ul className="list-disc pl-6">
                        {l.mastered.map((t, n) => (
                          <li key={n}>{t}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {l.paused ? <p>{l.paused} paused.</p> : null}
                </CardContent>
              </Card>
            ))}
            {andaUrl ? (
              <p>
                <a href={`${andaUrl}/imoye/records`} className="underline">
                  Read the full record on ANDA
                </a>
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  )
}
