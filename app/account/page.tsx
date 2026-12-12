import Link from "next/link"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Check, Minus } from "lucide-react"
import { AI_DAILY_LIMIT, entitlementsFor, getPlan } from "@/lib/entitlements"
import { SUBSCRIPTION_TIERS } from "@/lib/constants/subscriptions"
import { getSiblingAppUrl } from "@/lib/federation/config"
import { getActiveAllianceLink } from "@/lib/federation/authorize"
import { fetchAndaEntitlements } from "@/lib/federation/anda"
import { DeleteAccount } from "@/components/account/delete-account"
import { OrganisationControls } from "@/components/account/organisation-controls"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { invitationsFor, membershipsOf, otherMembers } from "@/lib/organizations"
import { answerInvitationAction, leaveOrganisationAction } from "@/app/account/organisation-actions"
import { ROLE_LABELS } from "@/lib/auth/roles"
import { NEWSLETTER_CONSENT } from "@/lib/newsletter"
import { NewsletterToggle } from "@/components/account/newsletter-toggle"
import { TelegramLink } from "@/components/account/telegram-link"
import { CompanionConsent } from "@/components/account/companion-consent"
import { hasCompanionConsent } from "@/lib/companion/consent"
import { telegramConfigured } from "@/lib/telegram/api"
import { CODE_MINUTES } from "@/lib/telegram/bot"
import { isEnabled } from "@/lib/features"
import { OrgShareControl } from "@/components/assessment/org-share-control"

function EntitlementList({ items }: { items: [string, boolean][] }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map(([label, on]) => (
        <li key={label} className="flex items-center gap-2">
          {on ? (
            <Check className="h-4 w-4 text-primary" aria-hidden="true" />
          ) : (
            <Minus className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          )}
          <span>
            {label}
            <span className="sr-only">{on ? ": included" : ": not included"}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export const metadata = { title: "Account" }

export default async function AccountPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/auth/login?redirect=%2Faccount")

  const plan = await getPlan(supabase, user.id)
  const ent = entitlementsFor(plan)
  // Telegram is offered only when the bot is set up and Ask is on for this person.
  const telegramOn = telegramConfigured() && (await isEnabled("ai.ask", { userId: user.id, plan }))
  const telegramLinked = telegramOn
    ? ((await createServiceRoleClient().from("telegram_links").select("chat_id", { count: "exact", head: true }).eq("user_id", user.id))
        .count ?? 0)
    : 0
  const andaUrl = getSiblingAppUrl()
  const link = andaUrl ? await getActiveAllianceLink(supabase, user.id) : null
  const anda = link ? await fetchAndaEntitlements({ localUserId: user.id, remoteUserId: link.remote_user_id }) : null

  // Organisations this user is the primary admin of (owner decision: hand
  // over or close before leaving). Service client: other members' emails
  // aren't readable through RLS; only orgs this user administers are loaded.
  let orgs: { id: string; name: string; closing_at: string | null; members: Awaited<ReturnType<typeof otherMembers>> }[] = []
  try {
    const service = createServiceRoleClient()
    const { data } = await service.from("organizations").select("id, name, closing_at").eq("admin_user_id", user.id)
    orgs = await Promise.all(
      (data ?? []).map(async (o) => ({ ...o, members: await otherMembers(service, o.id, user.id) })),
    )
  } catch {
    orgs = []
  }
  // Invitations sent to this person's own confirmed email, and organisations they belong to.
  let invitations: Awaited<ReturnType<typeof invitationsFor>> = []
  let memberships: Awaited<ReturnType<typeof membershipsOf>> = []
  try {
    const service = createServiceRoleClient()
    if (user.email && user.email_confirmed_at) invitations = await invitationsFor(service, user.email)
    memberships = await membershipsOf(service, user.id)
  } catch {
    // Not shown this time; nothing is changed.
  }
  // Screening summaries this person shares with organisations (their own rows only, by RLS).
  let shares: { assessmentId: string; orgId: string; orgName: string; sharedAt: string }[] = []
  try {
    const { data } = await supabase.from("organization_result_shares").select("assessment_id, organization_id, shared_at")
    const unique = new Map((data ?? []).map((s) => [`${s.assessment_id}|${s.organization_id}`, s]))
    if (unique.size) {
      const { data: names } = await createServiceRoleClient()
        .from("organizations")
        .select("id, name")
        .in("id", [...new Set([...unique.values()].map((s) => s.organization_id))])
      shares = [...unique.values()].map((s) => ({
        assessmentId: s.assessment_id,
        orgId: s.organization_id,
        orgName: names?.find((n) => n.id === s.organization_id)?.name ?? "an organisation",
        sharedAt: s.shared_at,
      }))
    }
  } catch {
    shares = []
  }
  // newsletter_subscribers is service-role only (scripts/028); read just this person's row.
  let newsletterOn = false
  try {
    const { data } = user.email
      ? await createServiceRoleClient()
          .from("newsletter_subscribers")
          .select("unsubscribed_at")
          .eq("email", user.email.toLowerCase())
          .maybeSingle()
      : { data: null }
    newsletterOn = !!data && !data.unsubscribed_at
  } catch {
    newsletterOn = false
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-3xl space-y-6">
        <Link href="/dashboard">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" aria-hidden="true" />
            Dashboard
          </Button>
        </Link>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Account</h1>
        <p className="text-muted-foreground">
          NeuRafiki and ANDA are billed separately. A plan in one never changes what you get in the other.
        </p>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              NeuRafiki <Badge variant="secondary">{SUBSCRIPTION_TIERS[plan].name}</Badge>
            </CardTitle>
            <CardDescription>{user.email}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <EntitlementList
              items={[
                ["Screening assessments", ent.assessment],
                [
                  ent.ai_companion
                    ? `AI companion (${AI_DAILY_LIMIT[plan]} messages a day)`
                    : "AI companion (not available on this site yet)",
                  ent.ai_companion,
                ],
                ["Check-ins", ent.check_ins],
                ["Follow-up tracking and reminders", ent.follow_up],
              ]}
            />
            <Link href="/dashboard/subscription">
              <Button variant="outline">Manage NeuRafiki plan</Button>
            </Link>
          </CardContent>
        </Card>

        {andaUrl && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-3">
                ANDA {anda && <Badge variant="secondary" className="capitalize">{anda.plan}</Badge>}
              </CardTitle>
              <CardDescription>
                {!link
                  ? "Not linked. Linking is optional and only needed if you want to share results or check-ins with ANDA."
                  : anda
                    ? "Linked account. ANDA's plan is managed in ANDA."
                    : "Linked, but ANDA's plan couldn't be loaded right now."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {anda && (
                <EntitlementList
                  items={[
                    ["Support plans (IEP)", anda.entitlements.iep],
                    ["Goals", anda.entitlements.goals],
                    ["Progress tracking", anda.entitlements.progress],
                    ["Reports", anda.entitlements.reports],
                    ["Support team", anda.entitlements.support_team],
                  ]}
                />
              )}
              <div className="flex flex-wrap gap-3">
                {link ? (
                  <a href={`${andaUrl}/account`} target="_blank" rel="noopener noreferrer">
                    <Button variant="outline">Manage ANDA</Button>
                  </a>
                ) : (
                  <Link href="/dashboard/connections">
                    <Button variant="outline">Link an ANDA account</Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {invitations.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Organisation invitations</CardTitle>
              <CardDescription>
                You become a member only if you accept. An organisation can&apos;t see your screenings or results;
                sharing a summary is a separate choice you make for each screening.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {invitations.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm">
                    <span className="font-medium">{i.orgName}</span> invited you as {ROLE_LABELS[i.role].toLowerCase()}. Ends{" "}
                    {new Date(i.expiresAt).toLocaleDateString("en-GB")}.
                  </p>
                  {/* One form per answer: the clicked button's own value did not reach the server action here. */}
                  <div className="flex gap-2">
                    <form action={answerInvitationAction}>
                      <input type="hidden" name="id" value={i.id} />
                      <input type="hidden" name="answer" value="accept" />
                      <Button type="submit" size="sm" aria-label={`Accept the invitation from ${i.orgName}`}>
                        Accept
                      </Button>
                    </form>
                    <form action={answerInvitationAction}>
                      <input type="hidden" name="id" value={i.id} />
                      <input type="hidden" name="answer" value="decline" />
                      <Button type="submit" size="sm" variant="outline" aria-label={`Decline the invitation from ${i.orgName}`}>
                        Decline
                      </Button>
                    </form>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {memberships.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Organisations you belong to</CardTitle>
              <CardDescription>
                You can leave at any time. Anything you shared with the organisation&apos;s group totals stops being
                shared when you leave.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {memberships.map((m) => (
                <div key={m.orgId} className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm">
                    <span className="font-medium">{m.orgName}</span> ({ROLE_LABELS[m.role]})
                  </p>
                  <form action={leaveOrganisationAction}>
                    <input type="hidden" name="org" value={m.orgId} />
                    <Button type="submit" size="sm" variant="outline" aria-label={`Leave ${m.orgName}`}>
                      Leave
                    </Button>
                  </form>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {orgs.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Organisations you run</CardTitle>
              <CardDescription>
                Before you can delete your account, hand each organisation over to another member. If you&apos;re the
                only member, you can close it instead.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {orgs.map((o) => (
                <OrganisationControls key={o.id} orgId={o.id} orgName={o.name} closingAt={o.closing_at} members={o.members} />
              ))}
            </CardContent>
          </Card>
        )}

        {shares.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>What you share with organisations</CardTitle>
              <CardDescription>
                Summaries you chose to include in an organisation&apos;s group totals. The organisation can&apos;t see
                your name or your results. Stopping removes you the next time its totals are updated.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {shares.map((s) => (
                <div key={`${s.assessmentId}|${s.orgId}`} className="space-y-1">
                  <p className="text-sm text-muted-foreground">
                    <Link href={`/assessment/${s.assessmentId}/results`} className="underline">
                      Screening
                    </Link>{" "}
                    shared on {new Date(s.sharedAt).toLocaleDateString("en-GB")}
                  </p>
                  <OrgShareControl assessmentId={s.assessmentId} orgId={s.orgId} orgName={s.orgName} shared />
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Newsletter</CardTitle>
            <CardDescription>{NEWSLETTER_CONSENT}</CardDescription>
          </CardHeader>
          <CardContent>
            <NewsletterToggle on={newsletterOn} />
          </CardContent>
        </Card>

        {ent.ai_companion && (
          <Card>
            <CardHeader>
              <CardTitle>AI companion</CardTitle>
              <CardDescription>
                The companion is optional. What you type in it is sent to the AI provider named in our privacy policy.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CompanionConsent consented={await hasCompanionConsent(supabase, user.id)} />
            </CardContent>
          </Card>
        )}

        {telegramOn && (
          <Card>
            <CardHeader>
              <CardTitle>Ask on Telegram</CardTitle>
              <CardDescription>
                Ask NeuRafiki questions in Telegram, which works on slow connections. Answers come only from approved
                sources, from an AI, not a person. Your questions pass through Telegram to reach us, so don&apos;t include
                names or other details that identify anyone. Screenings and results are never sent to Telegram.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TelegramLink linked={telegramLinked} minutes={CODE_MINUTES} />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Download your data</CardTitle>
            <CardDescription>
              A copy of everything we hold for your account in one file (JSON): profiles, screening answers and
              results, follow-ups, check-ins, consents and payments. The file contains health information, so keep it
              somewhere safe.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <a href="/api/account/export" download>
                Download my data
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Delete your account</CardTitle>
            <CardDescription>
              Permanently deletes your account and everything in it: profiles, screening answers and results,
              follow-ups, check-ins, consents and any link to ANDA. This can&apos;t be undone. Your ANDA account,
              if you have one, isn&apos;t affected.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DeleteAccount email={user.email ?? ""} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
