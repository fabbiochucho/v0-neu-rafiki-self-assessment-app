"use client"

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"

// One colour and one dash pattern per area, so lines can be told apart without relying on colour.
const LINES = [
  { stroke: "#1d4ed8", dash: undefined },
  { stroke: "#b45309", dash: "6 3" },
  { stroke: "#047857", dash: "2 3" },
  { stroke: "#be185d", dash: "8 3 2 3" },
  { stroke: "#6d28d9", dash: "4 4" },
  { stroke: "#0f766e", dash: "10 4" },
]

/**
 * Score by area over time. Decorative for assistive technology: the table on
 * the progress page carries the same numbers, so this is aria-hidden.
 */
export function ProgressChart({ data, domains }: { data: Record<string, string | number>[]; domains: string[] }) {
  return (
    <div aria-hidden="true">
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" />
          <YAxis domain={[0, 100]} unit="%" />
          <Tooltip />
          <Legend />
          {domains.map((d, i) => (
            <Line
              key={d}
              type="linear"
              dataKey={d}
              stroke={LINES[i % LINES.length].stroke}
              strokeDasharray={LINES[i % LINES.length].dash}
              strokeWidth={2}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
