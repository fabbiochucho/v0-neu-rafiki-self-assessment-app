// Loaded automatically into the client bundle by withSentryConfig's webpack
// plugin (see next.config.mjs). Leaving NEXT_PUBLIC_SENTRY_DSN unset makes
// Sentry.init a no-op, so this is safe to ship before a real DSN exists.
import * as Sentry from "@sentry/nextjs"
import { scrubBreadcrumb, scrubEvent } from "@/lib/sentry-scrub"

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1, // 10% of requests: keeps within the free Sentry quota
  debug: false,
  // Page paths only: no query strings, record ids, console text, request bodies or cookies.
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubEvent,
})
