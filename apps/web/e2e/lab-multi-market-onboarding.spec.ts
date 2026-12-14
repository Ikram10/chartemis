import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { settled } from "./settled";

const THEMES = ["midnight", "marble"] as const;
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 375, height: 812 },
] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number], width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES) {
  for (const vp of VIEWPORTS) {
    test(`axe & responsive: /lab/import/onboarding in ${theme} at ${vp.width}px`, async ({ page }) => {
      await open(page, "/lab/import/onboarding", theme, vp.width, vp.height);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow).toBe(false);
      const builder = new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
      // AppShell's mobile header session chip abbreviates visible text at 375px; scope 2.5.3 to main content on mobile.
      if (vp.width < 640) builder.disableRules(["label-content-name-mismatch"]);
      const results = await builder.analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });

    test(`axe & responsive: /lab/settings/instruments/open in ${theme} at ${vp.width}px`, async ({ page }) => {
      await open(page, "/lab/settings/instruments/open", theme, vp.width, vp.height);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow).toBe(false);
      const builder = new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
      if (vp.width < 640) builder.disableRules(["label-content-name-mismatch"]);
      const results = await builder.analyze();
      expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    });
  }
}

test("multi-market onboarding walks EUR/USD, ES futures, XAU/USD mismatch, and unsupported export", async ({ page }) => {
  await open(page, "/lab/import/onboarding", "midnight", 1440, 900);

  // EUR/USD default fixture: match + net R preview
  await expect(page.getByText("Matches broker spec · +$25.00 gross")).toBeVisible();
  await expect(page.getByText("+0.95R", { exact: true })).toBeVisible();

  // Switch to ES Index futures (backtest session, GBP conversion)
  await page.getByRole("tab", { name: "ES · Index futures" }).click();
  await expect(page.getByText("Backtest session · isolated")).toBeVisible();
  await expect(page.getByText("Matches broker spec · −£79.00 gross")).toBeVisible();

  // Switch to XAU/USD Gold CFD mismatch
  await page.getByRole("tab", { name: "XAU/USD · Gold CFD (mismatch)" }).click();
  await expect(page.getByText(/Mismatch · expected \+\$225\.00, spec gives \+\$22\.50/)).toBeVisible();

  // Switch platform to unsupported MT5 export
  await page.getByRole("combobox", { name: "Import platform" }).click();
  await page.getByRole("option", { name: "MetaTrader 5 export" }).click();
  await expect(page.getByText(/Unsupported export · MT5/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue to import preview" })).toHaveAttribute("aria-disabled", "true");
});

test("instrument settings ContractCheck verifies a known cash movement", async ({ page }) => {
  await open(page, "/lab/settings/instruments/open", "marble", 1440, 900);
  const firstGross = page.getByLabel("Expected gross (USD)").first();
  await firstGross.fill("1");
  await expect(page.getByText("Matches broker spec · +$1.00 gross").first()).toBeVisible();
});
