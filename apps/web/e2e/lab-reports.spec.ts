import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "./test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = ["/lab/reports/performance", "/lab/reports/tags/setups", "/lab/reports/tags/mistakes", "/lab/reports/tags/trend", "/lab/reports/models"] as const;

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

test("Performance: the metric picker changes the chart; the lead card shows PF 3.54 and expectancy", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const picker = page.getByRole("combobox", { name: "First chart: metric" });
  await expect(picker).toContainText("Net result, cumulative");
  await picker.click();
  await page.getByRole("option", { name: "Win rate" }).click();
  await expect(picker).toContainText("Win rate");
  await expect(page.getByRole("img", { name: /^Win rate by day/ })).toBeVisible();
  const lead = page.locator("section[aria-labelledby=perf-net]");
  await expect(lead).toContainText("3.54");
  await expect(lead).toContainText(/Expectancy.*\+0\.88Rof 12 with R/);
  await expect(page.locator("section[aria-labelledby=perf-net]")).toContainText("+10.57R");
});

test("Performance: R first hides Net/Gross and duplicate Average trade; $ restores both; privacy keeps R (P1-6)", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const lead = page.locator("section[aria-labelledby=perf-net]");
  const stats = page.locator("section[aria-labelledby=perf-stats]");
  await expect(lead).toContainText("+10.57R");
  await expect(stats).toContainText("−1.18R");
  await expect(page.getByRole("combobox", { name: "Results showing" })).toHaveCount(0);
  await expect(stats.locator("dt", { hasText: /^Average trade$/ })).toHaveCount(0);
  const group = page.getByRole("radiogroup", { name: "View mode" });
  await group.getByRole("radio", { name: "Account currency" }).click();
  await expect(lead).toContainText("+$10,554.45");
  await expect(page.getByRole("combobox", { name: "Results showing" })).toBeEnabled();
  await expect(stats.locator("dt", { hasText: /^Average trade$/ })).toHaveCount(1);
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(page.getByRole("main")).not.toContainText("10,554.45");
  await expect(page.getByRole("main")).not.toContainText("682.40");
  await expect(lead).toContainText("+10.57R");
  await expect(lead).toContainText("3.54");
});

test("Tags (Setups): every figure shows its trade count and is marked low sample", async ({ page }) => {
  await open(page, "/lab/reports/tags/setups");
  const summary = page.locator("section[aria-labelledby=tag-summary]");
  await expect(summary).toContainText("SLQ London sweep Asia");
  // One pill for the card (V1.1 P0-5), not one per row.
  await expect(summary.getByText("Low sample", { exact: true })).toHaveCount(1);
});

test("Tags (Mistakes): ranked by cost against the trades with no mistake; market chased first", async ({ page }) => {
  await open(page, "/lab/reports/tags/mistakes");
  const headline = page.getByRole("region", { name: "Costliest mistake" });
  await expect(headline).toContainText("Market chased");
  // The difference uses unrounded inputs. Subtracting the displayed values would give −2.00R.
  await expect(headline).toContainText(/Actual net\s*−1.06R\s*Difference vs clean\s*−2.01R/);
  const baseline = page.getByRole("region", { name: "Clean trades" });
  await expect(baseline).toContainText(/Clean baseline\s*\+0.94R per trade\s*6 trades/);
  const firstRow = page.locator("section[aria-labelledby=tag-summary] tbody tr").first();
  await expect(firstRow).toContainText("Market chased");
  await expect(firstRow.getByRole("cell").nth(1)).toHaveText("−1.06R");
  await expect(firstRow.getByRole("cell").nth(2)).toHaveText("−2.01R");
  await page.setViewportSize({ width: 375, height: 812 });
  await firstRow.evaluate((el) => el.scrollIntoView({ block: "center", inline: "start" }));
  for (const cell of (await firstRow.getByRole("cell").all()).slice(0, 3)) {
    await expect(cell).toBeInViewport({ ratio: 1 });
  }
});

test("Tags: the cross-analysis toggle switches to trade counts", async ({ page }) => {
  await open(page, "/lab/reports/tags/setups");
  const cross = page.locator("section[aria-labelledby=tag-cross]");
  await cross.getByRole("radio", { name: "Trades" }).click();
  // 2 Nov is USD/CAD; 9 and 19 Nov are EUR/USD.
  await expect(cross.getByRole("row", { name: /slq london sweep asia/i })).toHaveText(/slq london sweep asia\s*2\s*1/i);
});

test("the Reports menu collapses tag categories into one Tags entry with in-page category pills (P1-6 / D5)", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const nav = page.getByRole("navigation", { name: "Reports" });
  await nav.getByRole("button", { name: "Edge", exact: true }).click();
  await expect(page.getByRole("menuitem")).toHaveCount(8);
  await page.getByRole("menuitem", { name: "Tags", exact: true }).click();
  await expect(page).toHaveURL(/\/lab\/reports\/tags\//);
  await page.getByRole("navigation", { name: "Tag categories" }).getByRole("link", { name: "Mistakes", exact: true }).click();
  await expect(page).toHaveURL(/\/lab\/reports\/tags\/mistakes$/);
});

test("the Reports row works from the keyboard, and a drop-down names the report that is open", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const nav = page.getByRole("navigation", { name: "Reports" });
  await expect(nav.getByRole("link")).toHaveText(["Performance", "Calendar", "Compare", "Recaps & Insights"]);
  const edge = nav.getByRole("button", { name: "Edge", exact: true });
  await edge.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Models and rules" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(edge).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Models and rules" })).toBeFocused();
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Day & time" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/lab\/reports\/day-time$/);
  await nav.getByRole("button", { name: "Edge: Day & time" }).click();
  await expect(page.getByRole("menuitem", { name: "Day & time" })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current]")).toHaveCount(0);
});

test("the Reports row stays on one line, and is one picker where it wouldn't fit", async ({ page }) => {
  await open(page, "/lab/reports/psychology");
  const nav = page.getByRole("navigation", { name: "Reports" });
  for (const width of [1064, 1100, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(nav.getByRole("link", { name: "Performance" })).toBeVisible();
    expect((await nav.locator("ul").boundingBox())!.height, `${width}`).toBeLessThan(50);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}`).toBe(true);
  }
  for (const width of [768, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await expect(nav.getByRole("link", { name: "Performance" })).toBeHidden();
    await expect(nav.getByRole("combobox", { name: "Report: Mood & psychology" })).toBeVisible();
  }
});

test("Tags (Mistakes): a mistake that beat clean trades is never shown as a gain", async ({ page }) => {
  await open(page, "/lab/reports/tags/mistakes");
  const summary = page.locator("section[aria-labelledby=tag-summary]");
  await expect(summary.getByRole("row", { name: /entry can be refined/i })).toContainText("Outperformed clean trades");
  await expect(summary.locator(".text-laurel")).toHaveCount(0);
});

test("pips mode labels gross figures as gross", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /pips/i }).click();
  await expect(page.locator("section[aria-labelledby=perf-net]")).toContainText("Gross pips");
  await expect(page.getByRole("combobox", { name: "First chart: metric" })).toContainText("Gross pips, cumulative");
});

test("Performance: drawdowns are realised, no Sharpe or Sortino rows (not in V1), streak rule in the tooltip", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const stats = page.locator("section[aria-labelledby=perf-stats]");
  await expect(stats).toContainText("Max drawdown, realised");
  await expect(stats).toContainText("Average drawdown, realised, %");
  await expect(stats).toContainText("Max daily drawdown, realised");
  await expect(stats).toContainText("daily stop −2.0%");
  await expect(stats).not.toContainText("Sharpe");
  await expect(stats).toContainText("(12 days)");
  await expect(stats).toContainText("(3 Nov; daily stop −2.0%)");
  await stats.getByRole("button", { name: "About Max wins in a row" }).hover();
  await expect(page.getByText("A breakeven trade neither extends nor breaks a run.")).toBeVisible();
});

test("Mistakes: a mistake that outperformed carries the neutral note", async ({ page }) => {
  await open(page, "/lab/reports/tags/mistakes");
  const row = page.locator("section[aria-labelledby=tag-summary]").getByRole("row", { name: /entry can be refined/i });
  await expect(row).toContainText("Outperformed clean trades (n = 1)");
  // The sentence lives in the "About mistake cost" tip (V1.1 P0-5).
  await page.getByRole("button", { name: "About mistake cost" }).focus();
  await expect(page.locator("[data-slot=tooltip-content]").filter({ hasText: /Execution is graded separately from outcome/ })).toBeVisible();
});

test("privacy masks lots in the page, not only on screen (Performance)", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  await page.getByRole("button", { name: /Privacy/ }).click();
  const html = await page.locator("main").innerHTML();
  const avgLots = await page.locator("section[aria-labelledby=perf-stats] dt", { hasText: "Average daily volume" }).locator("xpath=..").innerText();
  expect(avgLots).toMatch(/•••\s*lots/);
  expect(html).not.toMatch(/\d+\.\d{2}<\/span> lots/);
});

test("Performance: the realised drawdown is fill by fill (5C), as the Dashboard and Health read it", async ({ page }) => {
  await open(page, "/lab/reports/performance");
  const stats = page.locator("section[aria-labelledby=perf-stats]");
  await expect(stats).toContainText("Max drawdown, realised(5 Nov → 12 Nov)");
  await expect(stats).toContainText("−1.1%");
  await expect(stats).toContainText("(5 episodes)");
  await expect(stats).toContainText("Recovery factor8.92");
  await expect(stats).toContainText("Average hold, breakeven (±0.1R)");
});

test("an old Overview link opens Performance", async ({ page }) => {
  await open(page, "/lab/reports/overview");
  await expect(page).toHaveURL(/\/lab\/reports\/performance$/);
});

test("Models and rules: a rule that cost nothing carries a mark, and its row stays one line", async ({ page }) => {
  await open(page, "/lab/reports/models");
  await expect(page.getByText("Outperformed when missed")).toHaveCount(0);
  const mark = page.getByRole("button", { name: /^Outperformed when missed: / }).first();
  await mark.focus();
  await expect(page.getByRole("tooltip")).toContainText("That is luck, not an edge.");
  const row = mark.locator("xpath=ancestor::tr");
  await expect(row).toContainText(/\d+ kept · \d+ missed/);
  expect((await row.boundingBox())!.height).toBeLessThanOrEqual(48);
});

test("Models and rules: each model's figures, each rule's follow rate and cost; privacy keeps R", async ({ page }) => {
  await open(page, "/lab/reports/models");
  await expect(page.getByRole("heading", { name: "Traditional SMC" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "SLQ" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Reports" }).getByRole("button", { name: "Edge: Models and rules" })).toBeVisible();
  await expect(page.getByText(/Discretionary trades are left out/)).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Rule cost" }).first()).toBeVisible();
  const card = page.locator("section[aria-labelledby=model-smc]");
  await expect(card).toContainText("+12.01R");
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(card).toContainText("+12.01R");
});
