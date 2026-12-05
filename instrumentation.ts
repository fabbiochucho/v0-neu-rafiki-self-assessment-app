import * as Sentry from "@sentry/nextjs"

// Server only: nothing runs on the edge runtime since proxy.ts moved to Node.js (Next.js 16).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config")
  }
}

export const onRequestError = Sentry.captureRequestError
