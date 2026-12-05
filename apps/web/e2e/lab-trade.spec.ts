import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/trade/19-nov",
  "/lab/trade/16-nov?tab=strategy",
  "/lab/trade/16-nov?tab=executions&pane=notes",
  "/lab/trade/12-oct",
  "/lab/trade/19-nov?pane=running-pnl",
  "/lab/trade/19-nov/excursion",
  "/lab/trade/19-nov/excursion/flag",
] as const;

async function openTrade(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible();
}

/**
 * Visible elements only: with a query the streamed page can leave a hidden copy of the prerendered
 * shell in the DOM (handoff, known issues).
 */
const visible = (page: Page, selector: string) => page.locator(selector).filter({ visible: true });
const hero = (page: Page) => visible(page, "section[aria-labelledby=trade-net]");

for (const theme of THEMES) {
  for (const path of ROUTES) {
    test(`axe: no accessibility violations on ${path} in ${theme}`, async ({ page }) => {
      await openTrade(page, path, theme);
      const results = await new AxeBuilder({ page: await settled(page) }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const summary = results.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.length} × ${v.help}`);
      expect(summary).toEqual([]);
    });
  }
}

test("19 Nov: unreviewed, net +1.95R in R and +$1,950.00 in $, R without money in privacy", async ({ page }) => {
  await openTrade(page, "/lab/trade/19-nov");
  await expect(page.getByRole("link", { name: "Grade this trade" })).toHaveAttribute("href", "/lab/grade/19-nov");
  await expect(hero(page)).toContainText("+1.95R");
  const group = page.getByRole("radiogroup", { name: "View mode" });
  await group.getByRole("radio", { name: "Account currency" }).click();
  await expect(hero(page)).toContainText("+$1,950.00");
  await group.getByRole("radio", { name: /Privacy/ }).click();
  await expect(hero(page)).toContainText("+1.95R");
  await expect(page.getByRole("main")).not.toContainText("$1,950.00");
});

test("12 Oct: stop equals entry, so No stop and no R figure; MFE gets a data-quality flag", async ({ page }) => {
  await openTrade(page, "/lab/trade/12-oct");
  await expect(hero(page)).toContainText("No stop");
  await expect(hero(page)).not.toContainText(/\dR\b/);
  await expect(page.getByText("Data quality").filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Notes" }).click();
  await expect(page.getByText(/differs from the trade target/)).toBeVisible();
});

test("16 Nov: the rubric shows 4/5, the star II reason and the automatic fail", async ({ page }) => {
  await openTrade(page, "/lab/trade/16-nov?tab=strategy");
  const rubric = visible(page, "section[aria-labelledby=trade-rubric]");
  await expect(rubric).toContainText("4/5 stars");
  await expect(rubric).toContainText("Automatic fail");
  await expect(rubric).toContainText("after the 12:36 limit");
  // The model's hard rules (its automatic fails), with the grading statuses.
  const hard = visible(page, "section[aria-labelledby=trade-hard-rules]");
  await expect(hard).toContainText("DXY swept and closed back inside on M15, before entry.");
  await expect(hard).toContainText("Missed");
  await expect(hard).toContainText("Met");
});

test("the Running P&L pane shows the fill points, the dashed-line legend and the price-data note in its (i)", async ({ page }) => {
  await openTrade(page, "/lab/trade/19-nov?pane=running-pnl");
  // Query routes leave a hidden prerendered copy (handoff, known issue): match visible text only.
  await expect(page.getByText("Straight line between fills (not the price path)").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "About this chart" }).filter({ visible: true }).focus();
  await expect(page.locator("[data-slot=tooltip-content]").filter({ hasText: /minute path needs price data/ })).toBeVisible();
  await expect(page.getByText("Entry −0.05R · close +1.95R").filter({ visible: true })).toBeVisible();
});

test("the left tabs are keyboard reachable and switch with the arrow keys", async ({ page }) => {
  await openTrade(page, "/lab/trade/16-nov");
  const stats = page.getByRole("tab", { name: "Stats" });
  await stats.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Strategy" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(visible(page, "section[aria-labelledby=trade-rubric]")).toBeVisible();
});

test("privacy masks lots, commission and swap on the trade page; pips stay visible", async ({ page }) => {
  await openTrade(page, "/lab/trade/19-nov");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  const main = page.getByRole("main");
  await expect(main).not.toContainText("10.00");
  await expect(main).not.toContainText("$50.00");
  await expect(main).toContainText("+20.0");
});

test("privacy on the Executions tab hides lots and commission; prices stay", async ({ page }) => {
  await openTrade(page, "/lab/trade/16-nov?tab=executions");
  await page.getByRole("radiogroup", { name: "View mode" }).getByRole("radio", { name: /Privacy/ }).click();
  const tab = page.getByRole("tabpanel").filter({ visible: true }).first();
  await expect(tab).toContainText("1.08310");
  const html = await tab.innerHTML();
  expect(html).not.toContain("10.00");
  expect(html).not.toContain("$50.00");
});

test("MAE / MFE: a value that breaks Q6 names its fill and can't be saved (Q128, Q129)", async ({ page }) => {
  await openTrade(page, "/lab/trade/19-nov/excursion/flag");
  const form = page.getByRole("form", { name: "MAE and MFE" });
  await expect(form).toContainText("MFE must be at or below the exit, 1.08225.");
  await expect(form).toContainText("MAE must be at or above the entry, 1.08425.");
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await expect(form.getByLabel("MFE")).toHaveAttribute("aria-invalid", "true");
  // Fixing the MFE leaves only the MAE problem.
  await form.getByLabel("MFE").fill("1.08190");
  await expect(form).not.toContainText("MFE must be");
  await expect(form.getByRole("button", { name: "Save" })).toBeDisabled();
  await form.getByLabel("MAE").fill("1.08460");
  await expect(form.getByRole("button", { name: "Save" })).toBeEnabled();
});

test("MAE / MFE: add, save, edit and clear; Escape cancels", async ({ page }) => {
  await openTrade(page, "/lab/trade/19-nov");
  await page.getByRole("button", { name: "Add MAE and MFE" }).filter({ visible: true }).click();
  const form = page.getByRole("form", { name: "MAE and MFE" });
  await expect(form.getByLabel("MAE")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Add MAE and MFE" }).filter({ visible: true })).toBeFocused();
  await page.getByRole("button", { name: "Add MAE and MFE" }).filter({ visible: true }).click();
  await form.getByLabel("MAE").fill("1.08460");
  await form.getByLabel("MFE").fill("1.08190");
  await form.getByLabel("MFE").press("Enter");
  await expect(visible(page, "dl").first()).toContainText("1.08460 / 1.08190");
  await expect(page.getByRole("status").filter({ hasText: "MAE and MFE saved." })).toBeAttached();
  // An abandoned edit never comes back: Escape, then Edit shows the stored prices.
  await page.getByRole("button", { name: "Edit MAE and MFE" }).filter({ visible: true }).click();
  await form.getByLabel("MAE").fill("1.09999");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Edit MAE and MFE" }).filter({ visible: true }).click();
  await expect(form.getByLabel("MAE")).toHaveValue("1.08460");
  // Clear asks first (Q27); Keep goes back, Clear removes.
  await form.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("group", { name: "Clear MAE and MFE?" }).getByRole("button", { name: "Keep" }).click();
  await form.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("group", { name: "Clear MAE and MFE?" }).getByRole("button", { name: "Clear" }).click();
  await expect(page.getByRole("button", { name: "Add MAE and MFE" }).filter({ visible: true })).toBeVisible();
  await expect(visible(page, "dl").first()).toContainText("Not recorded");
  // Add after Clear starts empty.
  await page.getByRole("button", { name: "Add MAE and MFE" }).filter({ visible: true }).click();
  await expect(form.getByLabel("MAE")).toHaveValue("");
});
