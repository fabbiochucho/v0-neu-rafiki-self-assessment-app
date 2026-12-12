import type React from "react"
import type { Metadata, Viewport } from "next"
import { Fraunces, JetBrains_Mono, Source_Sans_3 } from "next/font/google"
import { Analytics } from "@/components/analytics"
import { DemoBanner } from "@/components/demo/demo-banner"
import { SiteFooter } from "@/components/site-footer"
import { THREADS } from "@/lib/season"
import { todaySeason } from "@/lib/season-server"
import "./globals.css"

// Shared with ANDA so the two products read as one ecosystem (brief §4).
const sourceSans = Source_Sans_3({
  variable: "--font-source-sans",
  subsets: ["latin"],
  display: "swap",
})

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
})

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
})

const SITE = (process.env.NEXT_PUBLIC_APP_URL || "https://neurafiki.becomechange.institute").replace(/\/$/, "")

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  // A page's own title is shown as "Title | NeuRafiki".
  title: { default: "NeuRafiki - Neurodivergent Self-Assessment", template: "%s | NeuRafiki" },
  description: "Comprehensive neurodivergent self-assessment platform for African communities",
  // Each page names its own address as the preferred one.
  alternates: { canonical: "./" },
  // The picture on a shared link is drawn by app/opengraph-image.tsx.
  openGraph: {
    title: "NeuRafiki - Neurodivergent Self-Assessment",
    description: "Comprehensive neurodivergent self-assessment platform for African communities",
    type: "website",
    siteName: "NeuRafiki",
  },
  twitter: {
    card: "summary_large_image",
    title: "NeuRafiki - Neurodivergent Self-Assessment",
    description: "Comprehensive neurodivergent self-assessment platform for African communities",
  },
}

// The phone's browser bar takes the page's own background colour (--background, light and dark).
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f8f5" },
    { media: "(prefers-color-scheme: dark)", color: "#11131d" },
  ],
}

// The per-request CSP nonce (proxy.ts) only reaches pages rendered per
// request, so nothing is prerendered at build time.
export const dynamic = "force-dynamic"

import { SkipLink } from "@/components/skip-link"

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // On a celebration day the woven strips on every page take the day's colours (lib/season.ts).
  const season = await todaySeason()
  const threads = season ? (Object.fromEntries(THREADS.map((name, i) => [name, season.threads[i]])) as React.CSSProperties) : undefined
  return (
    <html lang="en" data-season={season?.key} style={threads} className={`${sourceSans.variable} ${fraunces.variable} ${jetbrainsMono.variable} antialiased`}>
      <body className="bg-background text-foreground font-sans antialiased">
        <SkipLink />
        <DemoBanner />
        {children}
        <SiteFooter />
        <Analytics />
      </body>
    </html>
  )
}
