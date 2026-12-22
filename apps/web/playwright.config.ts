import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/** Smoke tests run against a production build with placeholder Supabase settings (no network). */
export default defineConfig({
  testDir: "./e2e",
  // Signed-in journeys on the real migrations have their own config and job.
  testIgnore: "real-db/**",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // GitHub's shared machines are often several times slower than a desktop: more time there, the same checks.
  timeout: process.env.CI ? 90_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm exec next start --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
