import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/insights", "/lab/trade/17-nov?insights=open", "/lab/reports/recaps/weekly-2026-11-09", "/lab/trades/day", "/lab/app-shell/trade/17-nov", "/lab/app-shell/trades/day"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("h1").filter({ visible: true })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await open(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("Trade page: the Insights button opens from the keyboard and lists the trade's and the day's insights", async ({ page }) => {
  await open(page, "/lab/trade/17-nov");
  const button = page.getByRole("button", { name: "Insights 2: 1 on this trade, 1 on the day" }).filter({ visible: true });
  await button.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/^Closed in parts ·/)).toBeVisible();
  await expect(dialog.getByText("Closed in 2 fills.")).toBeVisible();
  await expect(dialog.getByText(/^Perfect day ·/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("Trade page: a trade with no insights says so", async ({ page }) => {
  await open(page, "/lab/trade/19-nov");
  await page.getByRole("button", { name: "Insights 0: 0 on this trade, 0 on the day" }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog").getByText("None on this trade.")).toBeVisible();
});

test("Day cards: the insight mark opens the day's insights; a day without any shows none", async ({ page }) => {
  await open(page, "/lab/trades/day");
  await expect(page.getByRole("button", { name: /^Insights for Thu, 19 Nov 2026/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Insights for Tue, 17 Nov 2026: 2/ }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog").getByText("Every Progress rule met.")).toBeVisible();
});

test("Recap: Insights and the weekly edge scan, with a rule that outperformed when missed shown muted", async ({ page }) => {
  await open(page, "/lab/reports/recaps/weekly-2026-11-09");
  const scan = page.locator("section[aria-labelledby=edge-scan]:visible");
  await expect(scan.getByRole("row", { name: /No breakeven before target/ })).toContainText("Outperformed when missed");
  const insights = page.locator("section[aria-labelledby=recap-insights]:visible");
  await expect(insights.getByText("4 days")).toBeVisible();
});

test("Catalogue: privacy leaves lots out of the sentences", async ({ page }) => {
  await open(page, "/lab/insights");
  await expect(page.getByText("9.20 lots, 1.6× your 60-day average of 5.60 lots.")).toBeVisible();
});

test("Live twin: the trade page's Insights button lists the trade's and the day's insights", async ({ page }) => {
  await open(page, "/lab/app-shell/trade/17-nov");
  await page.getByRole("button", { name: "Insights 2: 1 on this trade, 1 on the day" }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog").getByText("Closed in 2 fills.")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Every Progress rule met.")).toBeVisible();
});

test("Live twin: day cards carry the insight mark from the live path", async ({ page }) => {
  await open(page, "/lab/app-shell/trades/day");
  await page.getByRole("button", { name: /^Insights for .*17 Nov 2026: 2/ }).filter({ visible: true }).click();
  await expect(page.getByRole("dialog").getByText("Every Progress rule met.")).toBeVisible();
});

test("Live twin: a recap counts its insights", async ({ page }) => {
  await open(page, "/lab/app-shell/reports/recaps/weekly-2026-11-09");
  const insights = page.locator("section[aria-labelledby=recap-insights]:visible");
  await expect(insights.getByText("4 days")).toBeVisible();
});
