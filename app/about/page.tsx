import { KenteStrip } from "@/components/afro/kente-strip"
import { Brand } from "@/components/brand"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ArrowLeft } from "lucide-react"

export const metadata = {
  title: "About - NeuRafiki",
}

const link = "underline underline-offset-4 hover:text-primary"

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="bg-background">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Brand />
          </div>
          <Link href="/">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" aria-hidden="true" />
              Back
            </Button>
          </Link>
        </div>
        <KenteStrip height={6} />
      </header>

      <main className="container mx-auto px-4 py-12 md:py-20 max-w-5xl">
        <h1 className="text-4xl md:text-6xl font-semibold tracking-tight">About NeuRafiki</h1>
        <p className="mt-4 max-w-[38ch] text-xl md:text-2xl text-muted-foreground">
          Understanding your neurodivergent journey, culturally adapted for Africa.
        </p>

        <section aria-labelledby="mission" className="mt-14 md:mt-20 grid gap-4 md:grid-cols-[1fr_2fr] md:gap-12">
          <h2 id="mission" className="text-2xl font-semibold">
            Our mission
          </h2>
          <div className="max-w-[65ch] space-y-4 text-lg leading-relaxed">
            <p>
              NeuRafiki provides a privacy-first, accessible platform for neurodivergent self-assessment screening
              across domains such as autism spectrum, ADHD, dyslexia, dyspraxia, sensory processing, and executive
              function, built with African cultural and educational context in mind rather than adapted as an
              afterthought.
            </p>
            <p>
              Many neurodivergent individuals and families face real barriers to getting screened: too few
              specialists, long waitlists, distance from clinics, and cost. NeuRafiki doesn&apos;t replace clinical
              diagnosis, but it aims to give people an accessible first step, clarity on what to look into further,
              and a path to local professional support and resources.
            </p>
          </div>
        </section>

        <dl className="mt-14 md:mt-20 divide-y divide-border border-y border-border">
          <div className="grid gap-2 py-6 md:grid-cols-[1fr_2fr] md:gap-12">
            <dt className="font-display text-xl font-semibold">Culturally adapted</dt>
            <dd className="max-w-[65ch] leading-relaxed text-muted-foreground">
              Questions and recommendations designed around African cultural and educational contexts, not translated
              Western defaults.
            </dd>
          </div>
          <div className="grid gap-2 py-6 md:grid-cols-[1fr_2fr] md:gap-12">
            <dt className="font-display text-xl font-semibold">Privacy first</dt>
            <dd className="max-w-[65ch] leading-relaxed text-muted-foreground">
              Assessment data is encrypted at rest, gated behind explicit consent, and never sold. See our{" "}
              <Link href="/privacy" className={link}>
                Privacy Policy
              </Link>
              .
            </dd>
          </div>
          <div className="grid gap-2 py-6 md:grid-cols-[1fr_2fr] md:gap-12">
            <dt className="font-display text-xl font-semibold">Built for families</dt>
            <dd className="max-w-[65ch] leading-relaxed text-muted-foreground">
              Manage assessments for multiple family members or students, and track changes over time with follow-up
              screenings.
            </dd>
          </div>
        </dl>

        <section aria-labelledby="not-diagnosis" className="mt-14 md:mt-20 grid gap-4 md:grid-cols-[1fr_2fr] md:gap-12">
          <h2 id="not-diagnosis" className="text-2xl font-semibold">
            A screening tool, not a diagnosis
          </h2>
          <div className="max-w-[65ch] space-y-4 text-lg leading-relaxed">
            <p>
              NeuRafiki is a screening tool, not a diagnostic service. Results are designed to help you decide whether
              to seek a professional evaluation, they are not a substitute for one. If you or someone you support is
              in crisis, please see our{" "}
              <Link href="/support/resources" className={link}>
                support resources
              </Link>{" "}
              page.
            </p>
            <p className="text-base text-muted-foreground">
              Questions? Reach out via our{" "}
              <Link href="/contact" className={link}>
                contact page
              </Link>{" "}
              or check the{" "}
              <Link href="/faq" className={link}>
                FAQ
              </Link>
              .
            </p>
          </div>
        </section>
      </main>
    </div>
  )
}
