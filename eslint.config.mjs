// ESLint 9 "flat" config. Same rules as the old .eslintrc.json: Next.js core web vitals
// plus the jsx-a11y recommended set (WCAG 2.2 AA is a project rule, see AGENTS.md).
import { FlatCompat } from "@eslint/eslintrc"

const compat = new FlatCompat({ baseDirectory: import.meta.dirname })

const config = [
  { ignores: [".next/**", "next-env.d.ts", "node_modules/**", "test-results/**", "playwright-report/**"] },
  ...compat.config({ extends: ["next/core-web-vitals", "plugin:jsx-a11y/recommended"] }),
]

export default config
