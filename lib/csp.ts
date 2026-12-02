// Content-Security-Policy built per request in middleware.ts. Scripts must
// carry this request's nonce; 'strict-dynamic' lets those scripts load the
// rest (Next.js chunks, Vercel Analytics, Cloudflare Turnstile), so no inline
// script runs unless the server stamped it.
// A Supabase running on this machine (local development, the end-to-end tests) is
// allowed too. Anything else that isn't *.supabase.co stays blocked.
export function localSupabaseOrigin(url = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  return /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url ?? "") ? ` ${url}` : ""
}

export function buildCsp(nonce: string) {
  const dev = process.env.NODE_ENV !== "production"
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co${localSupabaseOrigin()} https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://challenges.cloudflare.com`,
    "frame-src https://challenges.cloudflare.com",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
  ].join("; ")
}
