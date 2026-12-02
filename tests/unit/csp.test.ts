import { describe, expect, it } from "vitest"
import { localSupabaseOrigin } from "@/lib/csp"

describe("localSupabaseOrigin", () => {
  it("allows only a Supabase on this machine", () => {
    expect(localSupabaseOrigin("http://127.0.0.1:54321")).toBe(" http://127.0.0.1:54321")
    expect(localSupabaseOrigin("http://localhost:54321")).toBe(" http://localhost:54321")
    for (const url of ["https://x.supabase.co", "http://evil.example:54321", "http://127.0.0.1:54321 https://evil.example", "http://127.0.0.1.evil.example:1", undefined]) {
      expect(localSupabaseOrigin(url)).toBe("")
    }
  })
})
