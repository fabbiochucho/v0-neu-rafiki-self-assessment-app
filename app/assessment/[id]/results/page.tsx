import { Tooltip } from "@/components/ui/tooltip"
import { isEnabled } from "@/lib/features"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import Link from "next/link"
import { Heart, ArrowLeft, Download, Calendar, TrendingUp, AlertCircle, CheckCircle2, AlertTriangle } from "lucide-react"
import { ResultsCharts } from "@/components/assessment/results-charts"
import { Companion } from "@/components/companion/companion"
import { isCompanionConfigured } from "@/lib/entitlements"
import { getSiblingAppUrl } from "@/lib/federation/config"
import { createServiceRoleClient } from "@/lib/supabase/service"
import { profileAge } from "@/lib/assessment/journey"
import { shareConsentText, shareableOrgs } from "@/lib/org-reports"
import { OrgShareControl } from "@/components/assessment/org-share-control"
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Bar, PieChart, Pie, Cell } from "recharts"

interface AssessmentResultsPageProps {
  params: Promise<{ id: string }>
}

export default async function AssessmentResultsPage({ params }: AssessmentResultsPageProps) {
  const { id } = await params
  const supabase = await createClient()

  const { data, error } = await supabase.auth.getUser()
  if (error || !data?.user) {
    redirect("/auth/login")
  }

  // Get assessment details with results
  const { data: assessment, error: assessmentError } = await supabase
    .from("assessments")
    .select(`
      *,
      user_profiles(*),
      assessment_results(*)
    `)
    .eq("id", id)
    .single()

  if (assessmentError || !assessment) {
    redirect("/dashboard")
  }

  // Verify user owns this assessment
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("user_id")
    .eq("id", assessment.profile_id)
    .single()

  if (!profile || profile.user_id !== data.user.id) {
    redirect("/dashboard")
  }

  const andaUrl = getSiblingAppUrl()

  // Organisations (schools, clinics) this person belongs to that have group reports on,
  // and whether this screening's summary is already shared with each. Empty for most people.
  let shareOrgs: { id: string; name: string; shared: boolean }[] = []
  if (assessment.status === "completed") {
    try {
      const orgs = await shareableOrgs(supabase, createServiceRoleClient(), data.user.id)
      const { data: shares } = orgs.length
        ? await supabase.from("organization_result_shares").select("organization_id").eq("assessment_id", id)
        : { data: [] as { organization_id: string }[] }
      shareOrgs = orgs.map((o) => ({ ...o, shared: !!shares?.some((s) => s.organization_id === o.id) }))
    } catch {
      shareOrgs = []
    }
  }
  const profileYears = profileAge(assessment.user_profiles)
  const forChild = profileYears > 0 && profileYears < 18
  const results = assessment.assessment_results || []
  const completedDate = new Date(assessment.completed_at).toLocaleDateString()

  const getRiskColor = (riskLevel: string) => {
    switch (riskLevel) {
      case "high":
        return "text-red-800 bg-red-50 border-red-200"
      case "moderate":
        return "text-yellow-800 bg-yellow-50 border-yellow-200"
      case "low":
        return "text-green-800 bg-green-50 border-green-200"
      default:
        return "text-gray-700 bg-gray-50 border-gray-200"
    }
  }

  const getRecommendations = (domainName: string, riskLevel: string) => {
    const baseRecommendations = {
      "Autism Spectrum": {
        high: "Consider consultation with a developmental pediatrician or autism specialist for comprehensive evaluation.",
        moderate: "Monitor social communication patterns and consider educational support strategies.",
        low: "Continue supporting social development through structured activities and peer interactions.",
      },
      ADHD: {
        high: "Recommend evaluation by a pediatrician or psychiatrist specializing in ADHD for potential diagnosis and treatment options.",
        moderate: "Implement organizational strategies and consider classroom accommodations if applicable.",
        low: "Continue with current support strategies and monitor attention patterns over time.",
      },
      "Dyslexia/Learning Differences": {
        high: "Seek educational assessment and consider specialized reading intervention programs.",
        moderate: "Implement reading support strategies and monitor academic progress closely.",
        low: "Continue with current educational support and celebrate reading achievements.",
      },
      "Sensory Processing": {
        high: "Consider occupational therapy evaluation for sensory integration strategies.",
        moderate: "Implement sensory accommodations in daily routines and environments.",
        low: "Continue supporting sensory preferences with environmental modifications as needed.",
      },
      "Dyspraxia/Motor Coordination": {
        high: "Consider an assessment by an occupational therapist or physiotherapist with experience in motor coordination.",
        moderate: "Break physical tasks into small steps, allow extra time for writing and self-care, and watch how coordination develops.",
        low: "Keep encouraging everyday movement, play and practical tasks, and note any changes over time.",
      },
      "Executive Function": {
        high: "Consider an evaluation by a psychologist or paediatrician, and ask the school or workplace about support with planning and organisation.",
        moderate: "Use routines, checklists and visual reminders, and break larger tasks into smaller steps.",
        low: "Continue with the routines and planning habits that already work, and note any changes over time.",
      },
    }

    return (
      baseRecommendations[domainName as keyof typeof baseRecommendations]?.[
        riskLevel as keyof (typeof baseRecommendations)["Autism Spectrum"]
      ] || "Consult with healthcare professionals for personalized guidance based on these results."
    )
  }

  // Prepare data for charts
  const chartData = results.map((result: any) => ({
    domain: result.domain_name,
    percentage: result.percentage_score,
    score: result.total_score,
    maxScore: result.max_possible_score,
    riskLevel: result.risk_level,
  }))

  const riskDistribution = {
    high: results.filter((r: any) => r.risk_level === "high").length,
    moderate: results.filter((r: any) => r.risk_level === "moderate").length,
    low: results.filter((r: any) => r.risk_level === "low").length,
  }

  const riskPieData = [
    { name: "High Risk", value: riskDistribution.high, fill: "#dc2626" },
    { name: "Moderate Risk", value: riskDistribution.moderate, fill: "#f59e0b" },
    { name: "Low Risk", value: riskDistribution.low, fill: "#10b981" },
  ].filter((item) => item.value > 0)

  const overallRiskLevel =
    riskDistribution.high > 0 ? "high" : riskDistribution.moderate > 0 ? "moderate" : "low"

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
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
            <a href={`/api/assessments/${id}/report`} download={`neurafiki-assessment-report-${id}.pdf`}>
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4 mr-2" />
                Export Report
              </Button>
            </a>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold mb-2">Assessment Results</h1>
              <p className="text-muted-foreground">
                Results for {assessment.user_profiles.preferred_name || assessment.user_profiles.full_name}
              </p>
            </div>
            <Badge variant="secondary" className="text-sm">
              Completed {completedDate}
            </Badge>
          </div>

          <div className="grid md:grid-cols-3 gap-4 mb-6">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Assessment Type</span>
                </div>
                <p className="text-lg font-semibold capitalize mt-1">{assessment.assessment_type.replace("_", " ")}</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Domains Assessed</span>
                </div>
                <p className="text-lg font-semibold mt-1">{results.length}</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <div className="flex items-center space-x-2">
                  <Heart className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Respondent</span>
                </div>
                <p className="text-lg font-semibold capitalize mt-1">{assessment.respondent_type.replace("_", " ")}</p>
              </CardContent>
            </Card>
          </div>
        </div>

        {shareOrgs.length > 0 && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>Share with your organisation</CardTitle>
              <CardDescription>
                Optional. Nothing is shared unless you tick the box and choose Share. Your organisation can&apos;t see
                whether you shared, and has agreed not to ask you to share or to show that you did.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {shareOrgs.map((o) => (
                <OrgShareControl
                  key={o.id}
                  assessmentId={id}
                  orgId={o.id}
                  orgName={o.name}
                  shared={o.shared}
                  consentText={shareConsentText(o.name, forChild)}
                />
              ))}
            </CardContent>
          </Card>
        )}

        {/* Completion + handoff to ANDA (cross-app contract) */}
        {assessment.status === "completed" && (
          <Card className="mb-8 border-primary/30 bg-primary/5">
            <CardHeader>
              <CardTitle>Your assessment is complete.</CardTitle>
              <CardDescription className="text-base text-foreground">
                Now let&apos;s turn what you&apos;ve learned into a practical support plan.
              </CardDescription>
            </CardHeader>
            {andaUrl && (
              <CardContent className="space-y-3">
                <a href={`${andaUrl}/welcome/from-neurafiki?assessment=${encodeURIComponent(id)}`}>
                  <Button>Continue to ANDA</Button>
                </a>
                <p className="text-sm text-muted-foreground">
                  ANDA, our sister service, helps you build a support plan. Continuing doesn&apos;t require an ANDA
                  subscription, and nothing from this screening is shared until you choose to share it.
                </p>
              </CardContent>
            )}
          </Card>
        )}

        {/* Results by Domain */}
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold">Screening results</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Scored by NeuRafiki from the answers given. These scores are the record. Explanations from the companion,
              your own observations and any professional&apos;s opinion are separate and never change them.
            </p>
          </div>

          {results.map((result: any) => (
            <Card key={result.id} className="overflow-hidden">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xl">{result.domain_name}</CardTitle>
                  <Badge className={getRiskColor(result.risk_level)}>
                    {result.risk_level.toUpperCase()} INDICATION
                  </Badge>
                </div>
                <CardDescription>
                  Score: {result.total_score} out of {result.max_possible_score} ({result.percentage_score.toFixed(1)}%)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Score Distribution</span>
                    <span className="text-sm text-muted-foreground">{result.percentage_score.toFixed(1)}%</span>
                  </div>
                  <Progress value={result.percentage_score} className="h-3" aria-label={`${result.domain_name} score`} />
                </div>

                <div className="p-4 bg-muted/50 rounded-lg">
                  <h4 className="font-medium mb-2">Recommendations</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {getRecommendations(result.domain_name, result.risk_level)}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {isCompanionConfigured() && assessment.status === "completed" && (
          <div className="mt-8">
            <h2 className="text-xl font-semibold mb-1">AI explanation</h2>
            <p className="text-sm text-muted-foreground mb-3">
              Separate from your screening results. Ask what the results mean, about strengths, areas to explore, or
              questions to bring to a professional or educator.
            </p>
            <Companion mode="after" assessmentId={id} askOn={await isEnabled("ai.ask", { userId: data.user.id })} />
          </div>
        )}

        {/* Charts Section */}
        <ResultsCharts chartData={chartData} riskPieData={riskPieData} />

        {/* Overall Risk Assessment Summary */}
        <Card className={`mt-8 border-2 ${overallRiskLevel === "high" ? "border-red-200 bg-red-50" : overallRiskLevel === "moderate" ? "border-yellow-200 bg-yellow-50" : "border-green-200 bg-green-50"}`}>
          <CardHeader>
            <div className="flex items-center space-x-3">
              {overallRiskLevel === "high" ? (
                <AlertCircle className="h-6 w-6 text-red-600" />
              ) : overallRiskLevel === "moderate" ? (
                <AlertTriangle className="h-6 w-6 text-yellow-600" />
              ) : (
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              )}
              <CardTitle className={overallRiskLevel === "high" ? "text-red-900" : overallRiskLevel === "moderate" ? "text-yellow-900" : "text-green-900"}>
                Overall Assessment Summary
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className={`text-sm leading-relaxed ${overallRiskLevel === "high" ? "text-red-800" : overallRiskLevel === "moderate" ? "text-yellow-800" : "text-green-800"}`}>
              {overallRiskLevel === "high"
                ? "This assessment indicates HIGH indicators across one or more domains. We strongly recommend scheduling a consultation with qualified healthcare professionals for comprehensive evaluation and personalized support planning."
                : overallRiskLevel === "moderate"
                  ? "This assessment indicates MODERATE indicators that warrant attention. Consider follow-up evaluations and implementing targeted support strategies while monitoring for changes."
                  : "This assessment indicates LOW indicators of concern. Continue with current support approaches and maintain regular monitoring."}
            </p>
          </CardContent>
        </Card>

        {/* Important Disclaimer */}
        <Card className="mt-8 border-amber-200 bg-amber-50">
          <CardHeader>
            <CardTitle className="text-amber-800">Important Disclaimer</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-amber-700 text-sm leading-relaxed">
              These results are for screening purposes only and do not constitute a medical diagnosis. The assessment is
              designed to identify areas that may benefit from further professional evaluation. Please consult with
              qualified healthcare professionals, psychologists, or educational specialists for comprehensive assessment
              and diagnosis. Cultural factors and individual circumstances should always be considered when interpreting
              these results.
            </p>
          </CardContent>
        </Card>

        {/* Next Steps */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Next Steps</CardTitle>
            <CardDescription>Recommended actions based on your assessment results</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <Link href="/dashboard/appointments">
                <Button variant="outline" className="w-full justify-start bg-transparent">
                  <Calendar className="h-4 w-4 mr-2" />
                  Schedule Professional Consultation
                </Button>
              </Link>

              <Link href="/support/resources">
                <Button variant="outline" className="w-full justify-start bg-transparent">
                  <Heart className="h-4 w-4 mr-2" />
                  Find Local Support Services
                </Button>
              </Link>

              <Link href="/dashboard/followups">
                <Button variant="outline" className="w-full justify-start bg-transparent">
                  <TrendingUp className="h-4 w-4 mr-2" />
                  Schedule Follow-up Assessment
                </Button>
              </Link>

              <Link href="/dashboard/reports">
                <Button variant="outline" className="w-full justify-start bg-transparent">
                  <Download className="h-4 w-4 mr-2" />
                  View All Reports
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
