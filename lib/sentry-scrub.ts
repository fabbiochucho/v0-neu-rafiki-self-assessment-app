// What an error report may carry. Screening data is health data and web addresses here can hold
// one-time tokens (account linking, password reset, unsubscribe), so reports get page paths only,
// the same rule as analytics (lib/analytics-url.ts): no query strings, no record ids, no console
// text, no request bodies, cookies or headers.
import type { Breadcrumb, Event } from "@sentry/nextjs"

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
/** Works on full addresses, bare paths and text such as "GET https://...": cuts ?query and #hash, hides record ids. */
const cleanText = (s: string) => s.replace(/[?#]\S*/g, "").replace(UUID, "[id]")
const clean = <V>(v: V): V => (typeof v === "string" ? (cleanText(v) as V) : v)

export function scrubBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  // Console lines can contain anything a developer or a library chose to print.
  if (b.category === "console") return null
  if (b.data) for (const k of ["url", "from", "to"]) if (k in b.data) b.data[k] = clean(b.data[k])
  return b
}

export function scrubEvent<T extends Event>(event: T): T {
  if (event.request) event.request = { url: clean(event.request.url), method: event.request.method }
  if (event.transaction) event.transaction = cleanText(event.transaction)
  for (const span of event.spans ?? []) {
    if (span.description) span.description = cleanText(span.description)
    for (const k of ["url", "http.url", "url.full", "http.query", "url.query", "http.target", "url.path"]) {
      if (span.data && k in span.data) span.data[k] = k.endsWith("query") ? "" : clean(span.data[k])
    }
  }
  event.breadcrumbs = event.breadcrumbs?.flatMap((b) => scrubBreadcrumb(b) ?? [])
  return event
}
