import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Tokens only: colours live in globals.css (CLAUDE.md non-negotiable 5).
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/#[0-9a-fA-F]{3,8}\\b|rgba?\\(|oklch\\(|hsla?\\(/]",
          message: "No raw colours in components. Use a token (bg-surface, text-laurel, var(--color-…)).",
        },
        {
          selector: "TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b|rgba?\\(|oklch\\(|hsla?\\(/]",
          message: "No raw colours in components. Use a token (bg-surface, text-laurel, var(--color-…)).",
        },
      ],
    },
  },
  {
    // One link: it loads a page in advance only once you point at it (readiness plan 3.5).
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/components/ui/link.tsx"],
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "next/link", importNames: ["default"], message: "Use Link from @/components/ui/link." }] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
