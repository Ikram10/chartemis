import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

/** N05 (docs/design/evidence-drilldown.md): the evidence behind every cost figure, on the fixture month. */
const MODELS = "/lab/app-shell/reports/models";
const MISTAKES = "/lab/app-shell/reports/tags/mistakes";
const DASHBOARD = "/lab/app-shell/with-trades";
const RULE = "slq.s2.dxy-confirmed";
const THEMES = ["midnight", "marble"] as const;

async function open(page: Page, path: string, theme: (typeof THEMES)[number] = "midnight") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

const sheet = (page: Page) => page.getByRole("dialog");
/** A cost figure on the page: streamed sections sit in a hidden copy for a moment before React swaps them in. */
const visibleFigure = (page: Page, selector: string) => page.locator(selector).filter({ visible: true });

test("a rule cost opens its evidence, and Esc hands focus back to the figure", async ({ page }) => {
  await open(page, MODELS);
  const figure = visibleFigure(page, `[data-evidence="rule:${RULE}"]`);
  await expect(figure).toHaveAttribute("aria-haspopup", "dialog");
  await figure.click();
  await expect(sheet(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`evidence=rule%3A${RULE.replace(/\./g, "\\.")}`));
  await expect(page.locator("#evidence-title")).toBeFocused();
  await expect(sheet(page)).toContainText("Missed");
  await expect(sheet(page)).toContainText("1 trade with R");
  await expect(sheet(page)).toContainText("4 trades with R");
  await expect(sheet(page)).toContainText("Low sample");
  await expect(sheet(page)).toContainText("counts only, not added to this cost");
  await expect(sheet(page)).toContainText("Mon 16 Nov");
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  await expect(page).not.toHaveURL(/evidence=/);
  await expect(figure).toBeFocused();
  // The same figure opens again.
  await figure.click();
  await expect(sheet(page)).toBeVisible();
});

test("the sheet's figure equals the report's", async ({ page }) => {
  await open(page, MODELS);
  const figure = visibleFigure(page, `[data-evidence="rule:${RULE}"]`);
  const shown = (await figure.innerText()).match(/[−+]?\d+\.\d{2}R/)![0];
  await figure.click();
  await expect(sheet(page).getByText(shown, { exact: true }).first()).toBeVisible();
});

test("a trade row opens its Strategy tab, and Back reopens the sheet", async ({ page }) => {
  await open(page, `${MODELS}?evidence=rule%3A${RULE}`);
  await expect(sheet(page)).toBeVisible();
  await sheet(page).getByRole("link", { name: /16 Nov/ }).click();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trade\/16-nov\/strategy/);
  await page.goBack();
  await expect(sheet(page)).toBeVisible();
});

test("Open in Trades lists the same trades, keeping the page's filters", async ({ page }) => {
  await open(page, `${MODELS}?evidence=rule%3A${RULE}&side=long`);
  await sheet(page).getByRole("link", { name: /Open in Trades/ }).click();
  await expect(page).toHaveURL(/trades\/table\?.*side=long.*evidence=rule/);
  await expect(page).not.toHaveURL(/rule_missed=/);
  await expect(page.getByText(/^Behind the figure · SLQ: /)).toBeVisible();
  await expect(page.getByRole("list", { name: "Active filters" }).getByText(/Long/)).toBeVisible();
  await expect(page.getByText("Showing 1–1 of 1 trade")).toBeVisible();
  await page.getByRole("link", { name: /^Remove behind the figure/ }).click();
  await expect(page).not.toHaveURL(/evidence=/);
});

test("a mistake cost opens its evidence against clean graded trades", async ({ page }) => {
  await open(page, MISTAKES);
  await visibleFigure(page, '[data-evidence="tag:mistakes:market chased"]').click();
  await expect(sheet(page)).toContainText("Clean graded");
  await expect(sheet(page)).toContainText("With the mistake");
  await expect(sheet(page).getByRole("link", { name: /Open in Trades/ })).toHaveAttribute("href", /evidence=tag%3Amistakes%3Amarket/);
});

test("the Dashboard's rule costs open the same sheet", async ({ page }) => {
  await open(page, DASHBOARD);
  const figures = visibleFigure(page, "[data-evidence^='rule:']");
  await expect(figures.first()).toBeVisible();
  await figures.first().click();
  await expect(sheet(page)).toContainText("November 2026");
});

test("an unknown evidence id opens nothing", async ({ page }) => {
  await open(page, `${MODELS}?evidence=rule%3Anope`);
  await expect(page.getByRole("heading", { level: 1, name: "Reports" })).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
});

for (const theme of THEMES)
  for (const width of [375, 1440])
    test(`axe and no sideways scroll: evidence in ${theme} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, `${MODELS}?evidence=rule%3A${RULE}`, theme);
      await expect(sheet(page)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const results = await new AxeBuilder({ page: await settled(page) }).include('[data-slot="sheet-content"]').analyze();
      expect(results.violations).toEqual([]);
    });

test("each trade row names its screenshots, or says there is none", async ({ page }) => {
  await open(page, `${MISTAKES}?evidence=${encodeURIComponent("tag:mistakes:premature breakeven")}`);
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByText(/screenshot/).first()).toBeVisible();
});
