// Today's celebration for the person looking at the page (lib/season.ts has the rules). Server only.
//
// The country is the one chosen on the person's first profile; a signed-out visitor has none and
// gets only the days kept almost everywhere. Public holidays come from date.nager.at: this server
// asks it for a year and a two-letter country, nothing about the person, and keeps the answer a week.
// Eid is missing from that list for most countries, so lib/season.ts works it out from the Islamic calendar.
import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { COUNTRIES, season, type Holiday, type Season } from "@/lib/season"

const WEEK = 7 * 24 * 60 * 60

async function holidays(code: string, year: number): Promise<Holiday[]> {
  try {
    const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${code}`, {
      next: { revalidate: WEEK },
      signal: AbortSignal.timeout(3000),
    })
    const rows: unknown = res.status === 200 ? await res.json() : null
    if (!Array.isArray(rows)) return []
    // `global` is false for a holiday kept in only part of the country
    return rows
      .filter((h) => h?.global !== false && typeof h?.date === "string")
      .map((h) => ({ date: h.date as string, name: String(h.name ?? h.localName ?? "Public holiday") }))
  } catch {
    return [] // the list can't be reached: the days kept almost everywhere still show
  }
}

/** Once per request, however many parts of the page ask. Never throws: a celebration is decoration. */
export const todaySeason = cache(async (): Promise<Season | null> => {
  try {
    let country = ""
    try {
      const supabase = await createClient()
      // The session cookie is enough here: the row below is read under the person's own access rules.
      const { data } = await supabase.auth.getSession()
      if (data.session) {
        const { data: rows } = await supabase
          .from("user_profiles")
          .select("country")
          .eq("user_id", data.session.user.id)
          .order("created_at", { ascending: true })
          .limit(1)
        country = String(rows?.[0]?.country ?? "")
      }
    } catch {
      // the country can't be read: carry on as for a signed-out visitor
    }
    const place = COUNTRIES[country]
    // SEASON_PREVIEW_DAY (YYYY-MM-DD) shows any day's look on a test site; never set it in production.
    const day =
      process.env.SEASON_PREVIEW_DAY ||
      new Intl.DateTimeFormat("en-CA", { timeZone: place?.zone ?? "UTC" }).format(new Date())
    return season(day, place ? await holidays(place.code, Number(day.slice(0, 4))) : [], place ? country : "")
  } catch {
    return null
  }
})
