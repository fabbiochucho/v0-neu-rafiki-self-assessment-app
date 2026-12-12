import Link from "next/link"
import { SiteHeader } from "@/components/site-header"
import { readStaffMsg } from "@/lib/staff/flash"

/** Frame for staff pages: site header, back link, title and an optional status line. */
export function StaffPage({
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
  // Shown only when this server signed it (lib/staff/flash.ts): words in a link someone sent are ignored.
  const shown = readStaffMsg(message)
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader staff />
      <main className={`container mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 ${wide ? "" : "max-w-5xl"}`}>
        <header className="space-y-2">
          <Link href={back.href} className="text-sm text-primary underline">
            {back.label}
          </Link>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight">{title}</h1>
          {intro && <div className="text-muted-foreground">{intro}</div>}
          {shown && (
            <p role="status" className="rounded-md border bg-muted/40 px-3 py-2 text-base md:text-sm">
              {shown}
            </p>
          )}
        </header>
        {children}
      </main>
    </div>
  )
}

export const fieldClass = "rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm"
