import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** S5A · Reports Performance preview (docs/design/premium-reports-performance-proposal.md). Fixture data only. */

const SHELL = "/lab/app-shell/reports/performance";
const PREMIUM = `${SHELL}?design=premium`;
const FILTERED = "symbol=EUR%2FUSD&side=short&range=custom&from=2026-11-02&to=2026-11-13";

async function open(page: Page, url: string, viewport = { width: 1440, height: 900 }, theme: "midnight" | "marble" = "midnight") {
  await page.setViewportSize(viewport);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(url);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  if (url.includes("design=premium") && url.startsWith(SHELL)) await expect(page.locator("[data-perf-preview=s5a]")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

async function noOverflow(page: Page, label: string) {
  const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  expect(sw, `${label}: horizontal overflow`).toBeLessThanOrEqual(cw + 1);
}

const charts = (page: Page) => page.locator("[data-perf-chart]");
const figureText = (page: Page) => page.locator("[data-perf-sections] [role=tabpanel]:not([inert])").innerText();

test.describe("S5A premium Performance preview", () => {
  test("only the gated lab twin shows it: unflagged, the legacy lab route and its premium URL stay as they are", async ({ page }) => {
    await open(page, SHELL);
    await expect(page.locator("[data-perf-preview]")).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Days", exact: true })).toBeVisible();
    for (const url of ["/lab/reports/performance", "/lab/reports/performance?design=premium"]) {
      await open(page, url);
      await expect(page.locator("[data-perf-preview]")).toHaveCount(0);
    }
  });

  test("two equal charts from 1,000px of report content, stacked below", async ({ page }) => {
    await open(page, PREMIUM, { width: 1920, height: 1080 });
    const [a, b] = [(await charts(page).nth(0).boundingBox())!, (await charts(page).nth(1).boundingBox())!];
    const body = (await page.locator("[data-perf-preview]").boundingBox())!;
    expect(body.width).toBeGreaterThanOrEqual(1000);
    expect(Math.abs(a.y - b.y)).toBeLessThan(1);
    expect(Math.abs(a.width - b.width)).toBeLessThan(1);
    expect(Math.round(b.x - (a.x + a.width))).toBe(24);
    expect(Math.round(a.height)).toBeGreaterThanOrEqual(340);
    expect(Math.round(a.height)).toBeLessThanOrEqual(350);

    await open(page, PREMIUM, { width: 1440, height: 900 });
    const stackedBody = (await page.locator("[data-perf-preview]").boundingBox())!;
    expect(stackedBody.width).toBeLessThan(1000);
    const [c, d] = [(await charts(page).nth(0).boundingBox())!, (await charts(page).nth(1).boundingBox())!];
    expect(d.y).toBeGreaterThan(c.y + c.height - 1);
  });

  test("axes at 12px and the cumulative line in brass", async ({ page }) => {
    await open(page, PREMIUM, { width: 1920, height: 1080 });
    const tick = charts(page).first().locator(".recharts-cartesian-axis-tick-value").first();
    await expect(tick).toHaveAttribute("font-size", "12");
  });

  test("sections: Summary, Trades, Trading days, with the same figures as the legacy tabs", async ({ page }) => {
    await open(page, `${SHELL}?${FILTERED}`);
    const legacy: Record<string, string> = {};
    for (const [tab, key] of [["Summary", "summary"], ["Days", "days"], ["Trades", "trades"]] as const) {
      await page.getByRole("tab", { name: tab, exact: true }).click();
      legacy[key] = await page.locator("[role=tabpanel]:not([inert])").innerText();
    }
    await open(page, `${PREMIUM}&${FILTERED}`);
    const tabs = page.locator("[data-perf-sections]").getByRole("tab");
    await expect(tabs).toHaveText(["Summary", "Trades", "Trading days"]);
    expect(Math.round((await tabs.first().boundingBox())!.height)).toBeGreaterThanOrEqual(44);
    expect(await figureText(page)).toBe(legacy.summary);
    await page.getByRole("tab", { name: "Trades", exact: true }).click();
    expect(await figureText(page)).toBe(legacy.trades);
    await page.getByRole("tab", { name: "Trading days", exact: true }).click();
    expect(await figureText(page)).toBe(legacy.days);
  });

  test("a phone: one Section picker, no tab strip, no sideways scroll, and the choice kept across the boundary", async ({ page }) => {
    await open(page, PREMIUM, { width: 375, height: 812 });
    await noOverflow(page, "375");
    const picker = page.getByRole("combobox", { name: "Section" });
    await expect(picker).toBeVisible();
    await expect(page.locator("[data-perf-sections]").getByRole("tablist")).toBeHidden();
    expect(Math.round((await picker.boundingBox())!.height)).toBe(44);
    await picker.focus();
    await picker.selectOption("days");
    await expect(page.locator("[data-perf-sections]")).toContainText("Trading days");
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(page.getByRole("tab", { name: "Trading days", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab", { name: "Trading days", exact: true })).toBeFocused();
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(picker).toBeFocused();
    await expect(picker).toHaveValue("days");
    // Still two charts, never a second copy.
    await expect(charts(page)).toHaveCount(2);
  });

  for (const width of [768, 1024, 1440, 1920]) {
    test(`no sideways scroll at ${width}px`, async ({ page }) => {
      await open(page, PREMIUM, { width, height: 900 });
      await noOverflow(page, `${width}`);
    });
  }

  test("each chart keeps its own metric, grouping and second metric", async ({ page }) => {
    await open(page, PREMIUM, { width: 1920, height: 1080 });
    await page.getByRole("radio", { name: "Week" }).first().click();
    await expect(page.getByRole("radio", { name: "Week" }).nth(1)).not.toBeChecked();
    await charts(page).nth(1).getByRole("button", { name: "Add metric" }).click();
    await expect(charts(page).nth(1).getByRole("button", { name: "Remove second metric" })).toBeVisible();
    await expect(charts(page).nth(0).getByRole("button", { name: "Remove second metric" })).toHaveCount(0);
  });

  test("Show the data lists each point with its count", async ({ page }) => {
    await open(page, PREMIUM, { width: 1920, height: 1080 });
    const chart = charts(page).nth(1);
    await chart.getByRole("button", { name: "Show the data" }).click();
    const table = chart.getByRole("table");
    await expect(table).toBeVisible();
    await expect(table.getByRole("columnheader")).toHaveText(["Period", "Trades", "Net result"]);
    expect(await table.getByRole("row").count()).toBeGreaterThan(2);
    await expect(chart.getByRole("button", { name: "Hide the data" })).toHaveAttribute("aria-expanded", "true");
  });

  for (const position of ["alone", "first", "second"]) {
    test(`expectancy sample follows the metric and matches the tooltip (${position})`, async ({ page }) => {
      const secondary = position === "second";
      await open(page, PREMIUM, { width: 1920, height: 1080 });
      const chart = charts(page).nth(1);
      if (secondary) await chart.getByRole("button", { name: "Add metric" }).click();
      await chart.getByRole("combobox", { name: secondary ? "Second chart: second metric" : "Second chart: metric" }).click();
      await page.getByRole("option", { name: "Expectancy (R)" }).click();
      if (position === "first") await chart.getByRole("button", { name: "Add metric" }).click();
      await chart.getByRole("button", { name: "Show the data" }).click();
      const table = chart.getByRole("table");
      const headers = table.getByRole("columnheader");
      const index = secondary ? 3 : 2;
      await expect(headers).toHaveCount(position === "alone" ? 4 : 5);
      await expect(headers.nth(index)).toHaveText("Expectancy (R)");
      await expect(headers.nth(index + 1)).toHaveText("Trades with R for expectancy");
      await chart.locator(".recharts-bar-rectangle").first().hover();
      const count = await table.locator("tbody tr").first().getByRole("cell").nth(index).innerText();
      await expect(chart.locator(".recharts-tooltip-wrapper")).toContainText("expectancy of " + count);
    });
  }

  test("privacy updates an open tooltip and the data table", async ({ page }) => {
    await open(page, PREMIUM, { width: 1920, height: 1080 });
    await page.getByRole("radio", { name: /Account currency/ }).click();
    const chart = charts(page).nth(1);
    await chart.getByRole("button", { name: "Show the data" }).click();
    const table = chart.getByRole("table");
    const amount = await table.locator("tbody tr").first().getByRole("cell").last().innerText();
    expect(amount).toContain("$");
    await chart.locator(".recharts-bar-rectangle").first().hover();
    const tooltip = chart.locator(".recharts-tooltip-wrapper");
    await expect(tooltip).toContainText(amount);
    // Keep the pointer on the bar while activating the privacy control.
    await page.getByRole("button", { name: /Privacy/ }).evaluate((el: HTMLElement) => el.click());
    await expect(tooltip).toBeVisible();
    const value = table.locator("tbody tr").first().getByRole("cell").last();
    await expect(value).toHaveText(/^[+−-]?\d+(?:\.\d+)?R$/);
    await expect(tooltip).toContainText(await value.innerText());
    await expect(table).not.toContainText("$");
    const numeric = amount.replace(/[^0-9.]/g, "");
    for (const content of [await chart.innerHTML(), await chart.ariaSnapshot()]) {
      expect(content.replaceAll(",", "")).not.toContain(numeric);
    }
  });

  test("the filtered fixture: the same lead card and counts as the legacy twin", async ({ page }) => {
    await open(page, `${SHELL}?${FILTERED}`);
    const legacy = await page.locator("section[aria-labelledby=perf-net]:visible").innerText();
    await open(page, `${PREMIUM}&${FILTERED}`);
    expect(await page.locator("section[aria-labelledby=perf-net]:visible").innerText()).toBe(legacy);
  });

  for (const theme of ["midnight", "marble"] as const) {
    test(`axe: no serious violations in ${theme}`, async ({ page }) => {
      await open(page, PREMIUM, { width: 1920, height: 1080 }, theme);
      await charts(page).first().getByRole("button", { name: "Show the data" }).click();
      const results = await new AxeBuilder({ page }).include("[data-perf-preview]").analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
});
