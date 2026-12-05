// The staff panel's status line travels in the web address (?msg=) after an action. Each message
// carries a signature made on the server, so a link sent to a staff member can't put its own words
// in the panel. Server-only.
// ponytail: a signed message can be shown again from the same link (no expiry); add a timestamp
// to the signed text if that ever matters.
import { createHmac, timingSafeEqual } from "node:crypto"

function sign(text: string): string | null {
  // Keyed from a secret every deployment already has; the label keeps this use apart from any other.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return key ? createHmac("sha256", key).update(`staff-msg:${text}`).digest("base64url").slice(0, 22) : null
}

/** The value for ?msg= after a staff action: the text and its signature, ready for a web address. */
export function staffMsg(text: string): string {
  const t = text.slice(0, 500)
  return encodeURIComponent(`${t}.${sign(t) ?? ""}`)
}

/** The text of a ?msg= value, or null unless this server signed it. */
export function readStaffMsg(value?: string | null): string | null {
  if (!value) return null
  const dot = value.lastIndexOf(".")
  const text = value.slice(0, dot)
  const want = dot > 0 ? sign(text) : null
  if (!want) return null
  const got = Buffer.from(value.slice(dot + 1))
  const expected = Buffer.from(want)
  return got.length === expected.length && timingSafeEqual(got, expected) ? text : null
}
