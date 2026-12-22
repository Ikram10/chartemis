import { expect, test } from "@playwright/test";

/** UI upgrade PR 3 (Ikram, 10 Dec 2026): Grade, the trade page and Trades. */

test("Grade: a section you just marked stays open; Fold takes it to one line and Show rules opens it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/lab/grade/19-nov");
  await page.getByRole("radio", { name: "SLQ", exact: true }).click();
  await page.getByRole("button", { name: /^Mark all \d+ met/ }).filter({ visible: true }).first().click();
  // Marked during this visit, so it doesn't fold under the pointer; Fold takes it to one line.
  const section = page.getByRole("region", { name: /^Liquidity & DXY/ }).filter({ visible: true });
  await expect(section.getByRole("list")).toBeVisible();
  await section.getByRole("button", { name: "Fold" }).click();
  await expect(section).toContainText(/of \d+ met/);
  await expect(section.getByRole("list")).toBeHidden();
  await expect(section.getByRole("button", { name: "Show rules" })).toBeFocused();
  await section.getByRole("button", { name: "Show rules" }).click();
  await expect(section.getByRole("list")).toBeVisible();
  // Its Info line sits in the title's (i), not as a row.
  await expect(section.getByRole("button", { name: "About Liquidity & DXY" })).toBeVisible();
});

test("Trade page: the header carries the side, the net result and the grade; Stats come in three groups", async ({ page }) => {
  await page.goto("/lab/app-shell/trade/19-nov");
  const header = page.locator("[data-trade-net]");
  await expect(header).toContainText("+1.95R");
  await expect(header).toContainText("Not graded");
  // The result band: labelled, with its outcome word and the money beside R.
  await expect(page.getByRole("region", { name: /^Net result · Win/ })).toContainText("+$1,950.00");
  for (const name of ["Result", "Risk", "Timing"]) await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
  await expect(page.getByText(/FTMO 100k · Challenge · SLQ · cTrader import/)).toBeVisible();
});

test("Trades: the bar adds up the list, and J / K move between rows", async ({ page }) => {
  await page.goto("/lab/app-shell/trades/table");
  const bar = page.getByRole("main").locator("[data-trades-bar]");
  await expect(bar).toHaveCount(1); // a streamed page briefly holds two copies
  await expect(bar).toContainText("+10.57R");
  await expect(bar).toContainText("5 W · 3 BE · 4 L");
  await expect(bar).toContainText("11 of 12 graded");
  await expect(bar.getByRole("button", { name: /^Export CSV/ })).toBeVisible();
  // In the $ view the bar follows the unit: money, as the table's Net column.
  await page.getByRole("radiogroup", { name: "View mode" }).first().getByRole("radio", { name: "Account currency" }).click();
  await expect(bar).toContainText("$");
  await expect(bar).not.toContainText("+10.57R");
  await page.getByRole("radiogroup", { name: "View mode" }).first().getByRole("radio", { name: "R multiple" }).click();
  // Click the non-interactive heading rather than `body` (whose centre lands on a table row and navigates away).
  await page.getByRole("heading", { name: "Trades", level: 1 }).click();
  await page.keyboard.press("j");
  await expect(page.locator("a[data-row-link]").first()).toBeFocused();
  await page.keyboard.press("j");
  await expect(page.locator("a[data-row-link]").nth(1)).toBeFocused();
  await page.keyboard.press("k");
  await expect(page.locator("a[data-row-link]").first()).toBeFocused();
  await expect(page).toHaveURL(/\/lab\/app-shell\/trades\/table/);
});
