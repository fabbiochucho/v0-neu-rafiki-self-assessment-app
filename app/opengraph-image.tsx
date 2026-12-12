import { ImageResponse } from "next/og"

// The picture shown when a NeuRafiki link is shared: the name on the site's paper colour, closed by
// the woven strip's six thread colours (app/globals.css).
// ponytail: uses the built-in font; load Fraunces here if the card should match the site's headings.
export const alt = "NeuRafiki: neurodivergent self-assessment, culturally adapted for Africa"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const THREADS = ["#2f8674", "#d4a23c", "#b85f41", "#3b4a8c", "#232838", "#5e8a4a"]

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f9f8f5", color: "#1f2333" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 96px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ width: 96, height: 96, borderRadius: 48, background: "#3b4a8c", marginRight: 32 }} />
            <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: -3 }}>NeuRafiki</div>
          </div>
          <div style={{ marginTop: 36, fontSize: 44, color: "#515669", maxWidth: 900 }}>
            Neurodivergent self-assessment, culturally adapted for Africa.
          </div>
        </div>
        <div style={{ display: "flex", height: 36 }}>
          {THREADS.concat(THREADS).map((c, i) => (
            <div key={i} style={{ flex: 1, background: c }} />
          ))}
        </div>
      </div>
    ),
    size,
  )
}
