// Loaded by instrumentation.ts's register() when NEXT_RUNTIME === "edge"
// (covers middleware.ts, which runs on the edge runtime). Leaving SENTRY_DSN
// unset makes Sentry.init a no-op.
import * as Sentry from "@sentry/nextjs"
import { scrubBreadcrumb, scrubEvent } from "@/lib/sentry-scrub"

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 0.1, // 10% of requests: keeps within the free Sentry quota
  debug: false,
  // Page paths only: no query strings, record ids, console text, request bodies or cookies.
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubEvent,
})
