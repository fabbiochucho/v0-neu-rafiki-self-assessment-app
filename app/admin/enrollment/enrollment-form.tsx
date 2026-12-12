"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertCircle, Upload, CheckCircle2, Info } from "lucide-react"

interface EnrollmentResult {
  successful: number
  failed: number
  errors: string[]
}

/** orgs: the organisations this person administers (loaded by page.tsx); initial: the one to start on. */
export function EnrollmentForm({ orgs, initial }: { orgs: { id: string; name: string }[]; initial: string }) {
  const [csvContent, setCsvContent] = useState("")
  const [fileName, setFileName] = useState("pasted-data.csv")
  const [organizationId, setOrganizationId] = useState(initial)
  const [isLoading, setIsLoading] = useState(false)
  const [result, setResult] = useState<EnrollmentResult | null>(null)

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setFileName(file.name)
      const reader = new FileReader()
      reader.onload = (event) => {
        setCsvContent(event.target?.result as string)
      }
      reader.readAsText(file)
    }
  }

  const handlePasteCSV = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setCsvContent(e.target.value)
  }

  const processBulkEnrollment = async () => {
    if (!csvContent || !organizationId) return

    setIsLoading(true)

    try {
      const lines = csvContent.trim().split("\n")
      const headers = lines[0].split(",").map((h) => h.trim().toLowerCase())

      const rows = lines.slice(1).map((line) => {
        const values = line.split(",").map((v) => v.trim())
        const row: Record<string, string> = {}
        headers.forEach((header, index) => {
          row[header] = values[index]
        })
        return row
      })

      // organization_members.user_id is a hard FK to auth.users, so creating
      // members (and inviting anyone who doesn't have an account yet) has to
      // happen server-side with the service role -- see
      // app/api/admin/organizations/[id]/bulk-enroll/route.ts.
      const res = await fetch(`/api/admin/organizations/${organizationId}/bulk-enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows, fileName }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Bulk enrollment failed")

      setResult({ successful: data.successful, failed: data.failed, errors: data.errors })
    } catch (error: any) {
      console.error("Bulk enrollment error:", error)
      setResult({
        successful: 0,
        failed: csvContent.trim().split("\n").length - 1,
        errors: [error.message],
      })
    } finally {
      setIsLoading(false)
    }
  }

  const downloadTemplate = () => {
    const template =
      "email,name,role\nteacher1@school.com,Jane Teacher,teacher\nstaff1@school.com,John Staff,member"
    const element = document.createElement("a")
    element.setAttribute("href", "data:text/csv;charset=utf-8," + encodeURIComponent(template))
    element.setAttribute("download", "enrollment_template.csv")
    element.style.display = "none"
    document.body.appendChild(element)
    element.click()
    document.body.removeChild(element)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">Bulk enrollment</h1>
        <p className="text-muted-foreground">Import multiple participants at once via CSV</p>
      </div>

      <Alert className="bg-info-soft border-primary/30">
        <Info className="h-4 w-4 text-info-ink" />
        <AlertTitle>CSV format</AlertTitle>
        <AlertDescription className="text-info-ink">
          Upload a CSV file with columns: email, name, role (one of admin, teacher, hr_staff, or member, defaults to
          member). Only the email is required. Download the template to get started. Each person gets an email and
          becomes a member only when they accept on their Account page.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Upload CSV or paste data</CardTitle>
          <CardDescription>Select an organization and upload participant data</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="org">Organization</Label>
            <select
              id="org"
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              className="block w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="file">Upload CSV file</Label>
              <Input id="file" type="file" accept=".csv" onChange={handleFileUpload} className="cursor-pointer" />
            </div>
            <div className="flex items-end">
              <Button variant="outline" onClick={downloadTemplate} className="w-full bg-transparent">
                <Upload className="mr-2 h-4 w-4" />
                Download template
              </Button>
            </div>
          </div>

          <div>
            <Label htmlFor="paste">Or paste CSV data</Label>
            <Textarea
              id="paste"
              placeholder="email,name,role
participant@school.com,Participant Name,member"
              value={csvContent}
              onChange={handlePasteCSV}
              rows={6}
            />
          </div>

          <Button
            onClick={processBulkEnrollment}
            disabled={!csvContent || !organizationId || isLoading}
            className="w-full"
            size="lg"
          >
            {isLoading ? "Processing..." : "Start bulk enrollment"}
          </Button>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className={result.successful > 0 ? "text-ok-ink" : "text-muted-foreground"} />
              Enrollment results
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg bg-ok-soft p-4">
                <p className="text-sm text-ok-ink">Successful</p>
                <p className="text-3xl font-bold text-ok-ink">{result.successful}</p>
              </div>
              <div className="rounded-lg bg-danger-soft p-4">
                <p className="text-sm text-danger-ink">Failed</p>
                <p className="text-3xl font-bold text-danger-ink">{result.failed}</p>
              </div>
            </div>

            {result.errors.length > 0 && (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Errors</AlertTitle>
                <AlertDescription>
                  <ul className="mt-2 space-y-1 text-sm">
                    {result.errors.slice(0, 5).map((error, idx) => (
                      <li key={idx}>• {error}</li>
                    ))}
                    {result.errors.length > 5 && <li>• ... and {result.errors.length - 5} more errors</li>}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
