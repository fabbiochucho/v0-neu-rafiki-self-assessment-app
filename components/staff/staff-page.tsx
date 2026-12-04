import Link from "next/link"
import { headers } from "next/headers"
import { SiteHeader } from "@/components/site-header"

/**
 * The status line comes from the web address (?msg=) after a staff action. It is shown only when the
 * request came from this site, so a link sent to a staff member can't put its own words in the panel.
 * ponytail: relies on the Referer header; a signed or cookie-held message is the stricter version.
 */
async function trustedMessage(message?: string | null): Promise<string | null> {
  if (!message) return null
  const h = await headers()
  try {
    return new URL(h.get("referer") ?? "").host === h.get("host") ? message.slice(0, 500) : null
  } catch {
    return null
  }
}

/** Frame for staff pages: site header, back link, title and an optional status line. */
export async function StaffPage({
  title,
  intro,
  back = { href: "/staff", label: "Staff dashboard" },
  message,
  children,
  wide = false,
}: {
  title: string
  intro?: React.ReactNode
  back?: { href: string; label: string }
  message?: string | null
  children: React.ReactNode
  wide?: boolean
}) {
  const shown = await trustedMessage(message)
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className={`container mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 ${wide ? "" : "max-w-5xl"}`}>
        <header className="space-y-2">
          <Link href={back.href} className="text-sm text-primary underline">
            {back.label}
          </Link>
          <h1 className="text-3xl font-bold">{title}</h1>
          {intro && <div className="text-muted-foreground">{intro}</div>}
          {shown && (
            <p role="status" className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
              {shown}
            </p>
          )}
        </header>
        {children}
      </main>
    </div>
  )
}

export const fieldClass = "rounded-md border border-input bg-background px-3 py-2 text-sm"
