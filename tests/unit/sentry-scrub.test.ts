import { describe, expect, it } from "vitest"
import { scrubBreadcrumb, scrubEvent } from "@/lib/sentry-scrub"

const ID = "3f2b1c4d-1111-4abc-9def-0123456789ab"

describe("error reports carry page paths only", () => {
  it("drops console lines and cleans addresses in breadcrumbs", () => {
    expect(scrubBreadcrumb({ category: "console", message: "Login attempt with email: a@b.c" })).toBeNull()
    expect(scrubBreadcrumb({ category: "navigation", data: { from: "/auth/login?redirect=/connect?token=secret", to: `/assessment/${ID}/results` } })?.data).toEqual({
      from: "/auth/login",
      to: "/assessment/[id]/results",
    })
    expect(scrubBreadcrumb({ category: "fetch", data: { url: "https://x.example/api/newsletter/unsubscribe?token=secret", method: "GET" } })?.data?.url).toBe(
      "https://x.example/api/newsletter/unsubscribe",
    )
  })

  it("drops request bodies, cookies, headers and query strings from events", () => {
    const event = scrubEvent({
      request: { url: `https://x.example/connect?token=secret`, method: "POST", data: { answer: "often" }, cookies: { sb: "x" }, headers: { cookie: "x" }, query_string: "token=secret" },
      transaction: `/assessment/${ID}/questions`,
      breadcrumbs: [{ category: "console", message: "x" }, { category: "navigation", data: { to: "/dashboard?x=1" } }],
      spans: [{ description: "GET https://x.example/api/assessment?token=secret", data: { "http.query": "token=secret", "http.url": "https://x.example/a?token=secret" } }],
    } as never) as unknown as Record<string, never>
    const text = JSON.stringify(event)
    expect(text).not.toMatch(/secret|often|cookie|3f2b1c4d/)
    expect(event.request).toEqual({ url: "https://x.example/connect", method: "POST" })
    expect(event.transaction).toBe("/assessment/[id]/questions")
    expect(event.breadcrumbs).toHaveLength(1)
  })
})
