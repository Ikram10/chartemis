import { expect, test } from "@playwright/test";

test("a signed-out visitor is sent to sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "The anatomy of a perfect trade." })).toBeVisible();
});

for (const path of ["/settings/accounts", "/settings/accounts/add", "/settings/accounts/add/size", "/settings/accounts/add/rules", "/settings/accounts/00000000-0000-4000-8000-000000000000/edit", "/settings/accounts/00000000-0000-4000-8000-000000000000/promote", "/settings/trading", "/models", "/models/new", "/models/slq", "/models/slq/rules", "/settings/tags", "/settings/risk", "/settings/sessions", "/settings/news", "/settings/instruments", "/reports", "/reports/performance", "/reports/models", "/reports/tags/model", "/reports/overview", "/reports/tags/00000000-0000-4000-8000-000000000000", "/backtest", "/backtest/stats", "/backtest/compare", "/backtest/new", "/backtest/00000000-0000-4000-8000-000000000000", "/backtest/00000000-0000-4000-8000-000000000000/stats", "/trades/00000000-0000-4000-8000-000000000000/edit", "/review", "/review/2026-11-09"]) {
  test(`a signed-out visitor can't open ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  });
}

test("a refused account sees why", async ({ page }) => {
  await page.goto("/sign-in?error=not-allowed");
  await expect(page.getByText("This Google account does not have access to Chartemis.")).toBeVisible();
});

// The sign-in page is Midnight in both themes and has no toggle (P2-2), so the switch is checked in the app shell.
test("Midnight is the default theme and the toggle switches to Marble", async ({ page }) => {
  await page.goto("/lab/dashboard");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "midnight");
  await expect(html).toHaveCSS("background-color", "rgb(10, 14, 25)");

  await page.getByRole("button", { name: "Switch theme" }).first().click();
  await expect(html).toHaveAttribute("data-theme", "marble");
  await expect(html).toHaveCSS("background-color", "rgb(237, 239, 243)");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "marble");
});

test("the font voices load: Cinzel only in the wordmark (V1.1 P1-1)", async ({ page }) => {
  await page.goto("/sign-in");
  const family = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
  expect(await family(".type-wordmark")).toContain("Cinzel");
  expect(await family("h1")).toContain("Inter");
  expect(await family("button")).toContain("Inter");
});
