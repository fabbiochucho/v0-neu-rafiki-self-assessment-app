// Browser error reporting. Next.js loads this file itself (instrumentation-client), with either
// bundler; the old sentry.client.config.ts name is ignored by Turbopack, the Next.js 16 default.
// Leaving NEXT_PUBLIC_SENTRY_DSN unset makes Sentry.init a no-op. No Session Replay (AGENTS.md).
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

// Page-to-page moves inside the app are timed too; the scrubbing above applies to them.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
