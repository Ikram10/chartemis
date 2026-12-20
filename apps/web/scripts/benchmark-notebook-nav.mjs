/**
 * Reproducible production-build benchmark harness for S3B Unified Notebook Navigation (F7 / N-3).
 *
 * Usage (after `pnpm build`):
 *   node apps/web/scripts/benchmark-notebook-nav.mjs
 *
 * Measures against `next start` at 1440x900 on both 1,000 and 20,000 trade fixtures:
 *   - Warm-up + 5 measured runs per interaction (median & max reported)
 *   - Folder switch commit/paint (Daily Journal -> Trade Notes, asserting aria-expanded="true")
 *   - Search input responsiveness (input-to-paint) vs deferred filtered results ready
 *   - Sustained scrolling (20 frames): average frame interval & slow frames (> 20ms)
 *   - Mounted DOM row counts: initial, after late-entry selection, and after deep restoration (~350)
 */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..");
const require = createRequire(path.join(WEB_DIR, "package.json"));
const { chromium } = require("@playwright/test");

const PORT = 3106;
const BASE = `http://127.0.0.1:${PORT}`;
const RUNS = 5;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1));
}

async function waitReady(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

const server = spawn("pnpm", ["exec", "next", "start", "--port", String(PORT)], {
  cwd: WEB_DIR,
  shell: true,
  stdio: "ignore",
});

try {
  await waitReady(`${BASE}/sign-in`);
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const report = {
    environment: {
      build: "production (next start)",
      browser: `Chromium ${browser.version()}`,
      viewport: "1440x900",
      warmupRuns: 1,
      measuredRuns: RUNS,
    },
    datasets: {},
  };

  for (const size of [1000, 20000]) {
    const needle = size === 20000 ? "#19500" : "#950";
    await page.goto(`${BASE}/lab/app-shell/notebook/trade?design=premium&dataset=${size}`, { waitUntil: "networkidle" });
    const nav = page.locator('[data-slot="premium-notebook-nav"]');
    const list = nav.locator('ul[aria-label="Trade Notes notes"]');
    await list.waitFor({ state: "visible" });
    const initialRows = await list.locator("li").count();

    const switchSamples = [];
    const inputSamples = [];
    const resultsSamples = [];

    // 1 warm-up + RUNS measured iterations
    for (let run = 0; run <= RUNS; run++) {
      // Collapse Trade Notes by opening Daily Journal, asserting it actually opened
      const dayBtn = nav.getByRole("button", { name: /^Daily Journal/ });
      await dayBtn.click();
      await page.waitForFunction(
        () => document.querySelector('[data-slot="premium-notebook-nav"] button[data-folder-key="00000000-0000-4000-a000-000000000002"]')?.getAttribute("aria-expanded") === "true",
      );

      // Measure Trade Notes folder switch commit/paint and verify Trade Notes actually expanded
      const switchMs = await page.evaluate(async () => {
        const btn = document.querySelector('[data-slot="premium-notebook-nav"] button[data-folder-key="00000000-0000-4000-a000-000000000001"]');
        if (!btn) throw new Error("Trade Notes button not found");
        const t0 = performance.now();
        btn.click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (btn.getAttribute("aria-expanded") !== "true") throw new Error("Trade Notes did not expand");
        return Number((performance.now() - t0).toFixed(1));
      });

      // Measure search input responsiveness (input-to-paint) vs deferred filtered results ready
      const searchTimings = await page.evaluate(async (q) => {
        const input = document.querySelector('[data-slot="premium-notebook-nav"] input[type="search"]');
        if (!input) throw new Error("Search input not found");
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        const t0 = performance.now();
        setter.call(input, q);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((r) => requestAnimationFrame(r));
        const inputMs = Number((performance.now() - t0).toFixed(1));

        // Wait until live status reflects the 1 filtered match
        const statusEl = document.querySelector('[data-slot="premium-notebook-nav"] [role="status"]');
        while (!statusEl?.textContent?.includes("1 note match")) {
          await new Promise((r) => requestAnimationFrame(r));
        }
        const resultsMs = Number((performance.now() - t0).toFixed(1));
        return { inputMs, resultsMs };
      }, needle);

      // Clear search
      await nav.getByRole("searchbox", { name: "Search in Trade Notes" }).fill("");
      await page.waitForFunction(
        () => !document.querySelector('[data-slot="premium-notebook-nav"] [role="status"]')?.textContent?.includes("match"),
      );

      if (run > 0) {
        switchSamples.push(switchMs);
        inputSamples.push(searchTimings.inputMs);
        resultsSamples.push(searchTimings.resultsMs);
      }
    }

    // Measure sustained scrolling (20 frames)
    const scrollStats = await page.evaluate(async () => {
      const scroller = document.querySelector('[data-slot="notebook-nav-list-scroll"]');
      if (!scroller) throw new Error("Scroll container not found");
      scroller.scrollTop = 0;
      await new Promise((r) => requestAnimationFrame(r));
      const deltas = [];
      let prev = performance.now();
      for (let i = 1; i <= 20; i++) {
        scroller.scrollTop = i * 160;
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now();
        deltas.push(now - prev);
        prev = now;
      }
      const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      const slowFrames = deltas.filter((d) => d > 20).length;
      return {
        avgFrameMs: Number(avg.toFixed(1)),
        maxFrameMs: Number(Math.max(...deltas).toFixed(1)),
        slowFrames,
        totalFrames: deltas.length,
      };
    });

    // Load to 400 rows, scroll to ~350, search + clear, verify mounted rows stay bounded
    for (let step = 0; step < 3; step++) {
      await nav.getByRole("button", { name: /Show more notes/ }).click();
    }
    const deepRows = await list.locator("li").count();
    await page.evaluate(() => {
      const scroller = document.querySelector('[data-slot="notebook-nav-list-scroll"]');
      const target = scroller?.querySelectorAll("li[data-entry-key]")[349];
      target?.scrollIntoView({ block: "start" });
      scroller?.dispatchEvent(new Event("scroll"));
    });
    await nav.getByRole("searchbox", { name: "Search in Trade Notes" }).fill(needle);
    await page.waitForFunction(
      () => document.querySelector('[data-slot="premium-notebook-nav"] [role="status"]')?.textContent?.includes("1 note match"),
    );
    await nav.getByRole("searchbox", { name: "Search in Trade Notes" }).fill("");
    await page.waitForFunction(
      () => document.querySelectorAll('[data-slot="premium-notebook-nav"] ul[aria-label="Trade Notes notes"] li').length >= 350,
    );
    const deepRowsAfterRestore = await list.locator("li").count();

    report.datasets[size] = {
      folderSwitchMedianMs: median(switchSamples),
      folderSwitchMaxMs: Math.max(...switchSamples),
      inputResponseMedianMs: median(inputSamples),
      inputResponseMaxMs: Math.max(...inputSamples),
      resultsReadyMedianMs: median(resultsSamples),
      resultsReadyMaxMs: Math.max(...resultsSamples),
      ...scrollStats,
      initialRows,
      deepRows,
      deepRowsAfterRestore,
    };
  }

  console.log(JSON.stringify(report, null, 2));
  await browser.close();
} finally {
  server.kill();
}
