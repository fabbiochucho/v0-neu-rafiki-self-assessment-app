// ESLint flat config: Next.js core web vitals plus the jsx-a11y recommended rules
// (WCAG 2.2 AA is a project rule, see AGENTS.md). Run by `pnpm lint`; `next build` does not lint.
import nextVitals from "eslint-config-next/core-web-vitals"
import jsxA11y from "eslint-plugin-jsx-a11y"

const config = [
  { ignores: [".next/**", "next-env.d.ts", "node_modules/**", "test-results/**", "playwright-report/**"] },
  ...nextVitals,
  // eslint-config-next already loads the jsx-a11y plugin; this switches on its full recommended set.
  { files: ["**/*.{js,jsx,mjs,ts,tsx}"], rules: jsxA11y.flatConfigs.recommended.rules },
  // eslint-plugin-react-hooks 7 adds rules written for the React Compiler, which this app does not use.
  // They flag existing, working patterns (the time read while rendering on the server, state set in an
  // effect). Off, so the rules stay as they were before the Next.js 16 upgrade.
  // ponytail: switch them on one at a time if the React Compiler is ever adopted.
  {
    rules: {
      "react-hooks/purity": "off",
      "react-hooks/immutability": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]

export default config
