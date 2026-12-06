import { describe, expect, it } from "vitest"
import { THREADS, easter, eidOn, season } from "@/lib/season"

const NG = [
  { date: "2026-01-01", name: "New Year's Day" }, { date: "2026-04-03", name: "Good Friday" }, { date: "2026-04-06", name: "Easter Monday" },
  { date: "2026-05-01", name: "Workers' Day" }, { date: "2026-06-12", name: "Democracy Day" }, { date: "2026-10-01", name: "National Day" },
  { date: "2026-12-25", name: "Christmas Day" }, { date: "2026-12-28", name: "Boxing Day" },
]
// As date.nager.at lists them: Christmas on 7 January, Easter a week after the Western one.
const ET = [
  { date: "2026-01-07", name: "Christmas Day (Orthodox)" }, { date: "2026-03-02", name: "Adwa Victory Day" }, { date: "2026-04-10", name: "Good Friday" },
  { date: "2026-04-12", name: "Easter Sunday" }, { date: "2026-05-28", name: "Downfall of the Derg" }, { date: "2026-09-11", name: "Enkutatash" },
]
const MA = [{ date: "2026-01-01", name: "New Year's Day" }, { date: "2026-03-20", name: "Eid al-Fitr" }, { date: "2026-04-07", name: "Genocide Memorial Day" }, { date: "2026-11-18", name: "Independence Day" }]
const g = (day: string, list = NG, c = "nigeria") => season(day, list, c)?.greeting ?? null

describe("celebration days", () => {
  it("finds Easter Sunday", () => {
    expect([easter(2026), easter(2027), easter(2038)]).toEqual(["2026-04-05", "2027-03-28", "2038-04-25"])
  })

  it("greets Christmas, New Year and Easter on the right days in Nigeria", () => {
    expect([g("2026-12-25"), g("2026-12-26"), g("2026-12-31"), g("2026-01-01")]).toEqual(["Merry Christmas", "Happy Boxing Day", "Happy New Year's Eve", "Happy New Year"])
    expect([g("2026-12-17"), g("2026-12-18"), g("2026-12-28"), g("2026-01-02")]).toEqual([null, "Christmas is coming", "Season's greetings", null])
    expect(season("2026-12-24", NG, "nigeria")!.line).toBe("Tomorrow is Christmas Day.")
    // Good Friday is quiet.
    expect([g("2026-04-03"), g("2026-04-05"), g("2026-04-06")]).toEqual([null, "Happy Easter", "Happy Easter Monday"])
  })

  it("greets a country's own days, in its flag colours", () => {
    expect([g("2026-10-01"), g("2026-06-12"), g("2026-05-01"), g("2026-07-15")]).toEqual(["Happy National Day", "Happy Democracy Day", "Happy Workers' Day", null])
    const day = season("2026-10-01", NG, "nigeria")!
    expect(day.line).toBe("Celebrating with everyone in Nigeria.")
    expect(day.threads).toEqual(["#008751", "#FFFFFF", "#008751", "#008751", "#FFFFFF", "#008751"])
  })

  it("follows the country's own Christmas and Easter dates", () => {
    expect([g("2026-12-25", ET, "ethiopia"), g("2026-12-20", ET, "ethiopia"), g("2026-01-07", ET, "ethiopia")]).toEqual([null, null, "Merry Christmas"])
    expect([g("2026-04-05", ET, "ethiopia"), g("2026-04-12", ET, "ethiopia"), g("2026-04-13", ET, "ethiopia")]).toEqual([null, "Happy Easter", "Happy Easter Monday"])
    expect([g("2026-09-11", ET, "ethiopia"), g("2026-03-02", ET, "ethiopia")]).toEqual(["Happy Enkutatash", "Happy Adwa Victory Day"])
  })

  it("leaves out Christmas and Easter where the country doesn't keep them, and never greets a day of mourning", () => {
    expect([g("2026-12-25", MA, "morocco"), g("2026-04-05", MA, "morocco"), g("2026-01-01", MA, "morocco")]).toEqual([null, null, "Happy New Year"])
    expect([g("2026-03-20", MA, "morocco"), g("2026-04-07", MA, "morocco"), g("2026-11-18", MA, "morocco")]).toEqual(["Eid Mubarak", null, "Happy Independence Day"])
    expect(g("2026-05-28", ET, "ethiopia")).toBeNull()
  })

  it("shows only the widely kept days when the country isn't known", () => {
    expect([g("2026-12-25", [], ""), g("2026-04-05", [], ""), g("2026-10-01", [], "")]).toEqual(["Merry Christmas", "Happy Easter", null])
  })

  it("marks United Nations and African Union days, after a country's own day and never over mourning", () => {
    expect([g("2026-04-02"), g("2026-12-03"), g("2026-10-10", [], "")]).toEqual(["World Autism Awareness Day", "International Day of Persons with Disabilities", "World Mental Health Day"])
    expect(season("2026-04-02", NG, "nigeria")!.key).toBe("world")
    // Morocco's own day wins on a shared date; a day of mourning silences the world day.
    expect(g("2026-10-24", [...MA, { date: "2026-10-24", name: "Unity Day" }], "morocco")).toBe("Happy Unity Day")
    expect(g("2026-04-07", MA, "morocco")).toBeNull()
    expect(g("2026-04-07")).toBe("World Health Day")
  })

  it("gives every look a colour for each thread", () => {
    for (const d of ["2026-12-25", "2026-01-01", "2026-04-05", "2026-10-01", "2026-04-02"]) expect(season(d, NG, "nigeria")!.threads).toHaveLength(THREADS.length)
  })
})

describe("Eid from the Islamic calendar", () => {
  it("finds both Eids on the days they were kept", () => {
    expect([eidOn("2025-03-30"), eidOn("2026-03-20")]).toEqual(["Eid al-Fitr", "Eid al-Fitr"])
    expect([eidOn("2025-06-06"), eidOn("2026-05-27")]).toEqual(["Eid al-Adha", "Eid al-Adha"])
    expect([eidOn("2026-03-19"), eidOn("2026-05-28")]).toEqual([null, null])
  })

  it("greets where Eid is a public holiday, even when the holiday list has no Eid", () => {
    expect(season("2026-03-20", NG, "nigeria")?.line).toBe("Today is Eid al-Fitr. Wishing you and your family a blessed day.")
    expect(g("2026-05-27", NG, "nigeria")).toBe("Eid Mubarak")
    expect(g("2026-03-20", NG, "south-africa")).toBeNull()
    expect(g("2026-03-20", [], "")).toBeNull()
  })
})
