import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

/** 5A: the live Filters and Date range, kept in the URL, on the fixture month. */
const PATH = "/lab/app-shell/with-trades";
const THEMES = ["midnight", "marble"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page.waitForLoadState("networkidle");
}

const netR = (page: Page) => page.getByText(/^[+−]\d+\.\d{2}R$/).first();

for (const theme of THEMES)
  test(`axe: filtered Dashboard in ${theme}`, async ({ page }) => {
    await open(page, `${PATH}?symbol=EUR%2FUSD&side=short`, theme);
    const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
  });

test("Apply puts the filters in the URL; the KPIs, chips and one copy of the page follow", async ({ page }) => {
  await open(page, PATH);
  await expect(netR(page)).toHaveText("+10.57R");
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByText("Short", { exact: true }).click();
  // A draft: nothing changes until Apply.
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/side=short/);
  await expect(page.getByRole("list", { name: "Active filters" })).toContainText("Side: Short");
  await expect(page.getByRole("button", { name: "1 filter" })).toBeVisible();
  // The streamed page never leaves a second copy behind (handoff 1C-ii, checked in 5A).
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(netR(page)).not.toHaveText("+10.57R");
});

test("Cancel drops the draft", async ({ page }) => {
  await open(page, PATH);
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByText("Long", { exact: true }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  await expect(page.getByRole("list", { name: "Active filters" })).toHaveCount(0);
});

test("a chip removes its filter; Clear all removes every one", async ({ page }) => {
  await open(page, `${PATH}?symbol=EUR%2FUSD&side=short`);
  await page.getByRole("button", { name: "Remove filter Side: Short" }).click();
  await expect(page).toHaveURL(/symbol=EUR%2FUSD$/);
  await page.getByRole("button", { name: "Clear all filters" }).click();
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  await expect(netR(page)).toHaveText("+10.57R");
});

test("removing a chip moves focus to the next chip; Clear filters on no match keeps the range", async ({ page }) => {
  await open(page, `${PATH}?symbol=EUR%2FUSD&side=short`);
  await page.getByRole("button", { name: "Remove filter Symbol: EUR/USD" }).click();
  await expect(page.getByRole("button", { name: "Remove filter Side: Short" })).toBeFocused();
  await expect(page.getByRole("status").filter({ hasText: "Filtered: " })).toContainText("All time");
  await open(page, `${PATH}?side=long&range=last-month`);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\?range=last-month$/);
  await expect(page.getByRole("button", { name: "Filters", exact: true })).toBeFocused();
});

test("a date preset and a custom range narrow the figures; nothing matching says so", async ({ page }) => {
  await open(page, PATH);
  await page.getByRole("button", { name: /All time/ }).click();
  await page.getByLabel("Start date").fill("2026-11-16");
  await page.getByLabel("End date").fill("2026-11-20");
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(page).toHaveURL(/range=custom&from=2026-11-16&to=2026-11-20/);
  await expect(page.getByRole("button", { name: "16–20 Nov 2026" })).toBeVisible();
  await page.getByRole("button", { name: "16–20 Nov 2026" }).click();
  await page.getByRole("button", { name: "Last month" }).click();
  await expect(page.getByRole("status").filter({ hasText: "No trades match" })).toBeVisible();
});
