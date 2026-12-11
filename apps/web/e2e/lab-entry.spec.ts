import AxeBuilder from "@axe-core/playwright";
import { settled } from "./settled";
import { expect, test, type Page } from "@playwright/test";

const THEMES = ["midnight", "marble"] as const;
const ROUTES = [
  "/lab/add-trade",
  "/lab/add-trade/filled",
  "/lab/add-trade/no-stop",
  "/lab/add-trade/missed",
  "/lab/import",
  "/lab/import/preview",
  "/lab/import/first",
  "/lab/import/done",
  "/lab/import/first/done",
] as const;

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

test("Add trade: the 19 Nov fills preview +1.95R; changing the exit updates it live", async ({ page }) => {
  await open(page, "/lab/add-trade/filled");
  await expect(page.getByText("+1.95R")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save trade" })).toBeEnabled();
  await page.getByLabel("Fill 2 price").fill("1.08525");
  await expect(page.getByText("−1.05R")).toBeVisible();
});

test("Add trade: Save is disabled until pair, fills, stop and model are filled", async ({ page }) => {
  await open(page, "/lab/add-trade");
  await expect(page.getByRole("button", { name: "Save trade" })).toBeDisabled();
  await expect(page.getByText(/Still needed: Pair · An entry fill · An exit fill · Stop \(or tick No stop\) · Model/)).toBeVisible();
});

test("Add trade: a stop on the profit side shows No stop; ticking No stop allows saving", async ({ page }) => {
  await open(page, "/lab/add-trade/no-stop");
  await expect(page.getByText("No stop", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save trade" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "No stop" }).click();
  await expect(page.getByRole("button", { name: "Save trade" })).toBeEnabled();
});

test("Import: the month's file again adds only 19 Nov; a first import flags six moved stops", async ({ page }) => {
  await open(page, "/lab/import/preview");
  await expect(page.locator("section[aria-labelledby=import-summary]")).toContainText("1 new");
  await expect(page.locator("section[aria-labelledby=import-summary]")).toContainText("11 (skipped)");
  await open(page, "/lab/import/first");
  await expect(page.locator("section[aria-labelledby=import-new]").getByRole("textbox", { name: /Initial stop needed/ })).toHaveCount(6);
  const stop5 = page.getByLabel(/Initial stop needed for EUR\/USD 5 Nov/);
  // A stop above entry on a long is refused, and the trade still counts as missing its stop.
  await stop5.fill("1.08400");
  await expect(page.getByText("On the profit side of entry")).toBeVisible();
  await expect(page.getByText("6 trades have no initial stop yet")).toBeVisible();
  await stop5.fill("1.08215");
  await expect(page.getByText("5 trades have no initial stop yet")).toBeVisible();
});

test("Import done: Undo import removes the batch", async ({ page }) => {
  await open(page, "/lab/import/done");
  await page.getByRole("button", { name: "Undo import" }).click();
  await page.getByRole("button", { name: "Yes, undo import" }).click();
  await expect(page.getByRole("heading", { name: "Import undone" })).toBeVisible();
});

test("first import done: 12 imported, 6 with the No stop flag", async ({ page }) => {
  await open(page, "/lab/import/first/done");
  await expect(page.getByRole("heading", { name: "12 trades imported" })).toBeVisible();
  await expect(page.getByText(/6 imported with the No stop flag/)).toBeVisible();
});

test("the sidebar's Add trade opens the form", async ({ page }) => {
  await open(page, "/lab/dashboard");
  await page.getByRole("link", { name: "Add trade" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/lab\/add-trade$/);
});

test("an invalid field is ochre at rest and shows the focus ring when focused", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/lab/add-trade/no-stop");
  const field = page.locator("input[aria-invalid=true]").first();
  await expect(field).toBeVisible();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const border = () => field.evaluate((el) => getComputedStyle(el).borderTopColor);
  const rest = await border();
  await field.focus();
  await expect.poll(border).not.toBe(rest);
});

test("Add trade in privacy: size and cost inputs are blurred at rest and clear while focused", async ({ page }) => {
  await open(page, "/lab/add-trade/filled");
  await page.getByRole("button", { name: /Privacy/ }).click();
  const commission = page.getByRole("textbox", { name: "Fill 1 commission" });
  await expect(commission).toHaveClass(/blur-sm/);
  await expect(commission).toHaveCSS("filter", /blur/);
  await commission.focus();
  await expect(commission).toHaveCSS("filter", "none");
  // Prices are not size or money, so they stay clear.
  await expect(page.getByRole("textbox", { name: "Fill 1 price" })).not.toHaveClass(/blur-sm/);
});
