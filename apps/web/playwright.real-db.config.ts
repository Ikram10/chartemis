import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/**
 * Signed-in journeys on the repo's real migrations (e2e/real-db). Run `pnpm build` first, with the
 * placeholders in e2e/real-db/server.ts. One worker: it owns the loopback port the build points at.
 */
export default defineConfig({ ...base, testDir: "./e2e/real-db", testIgnore: [], fullyParallel: false, workers: 1, timeout: 60_000, use: { ...base.use, actionTimeout: 10_000 } });
