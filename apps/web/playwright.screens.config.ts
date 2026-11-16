import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/**
 * `pnpm screens`: captures every /lab route in both themes into design/screens/.
 * Runs against a production build (the root script builds first).
 */
export default defineConfig({
  testDir: "./screens",
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `pnpm exec next start --port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
