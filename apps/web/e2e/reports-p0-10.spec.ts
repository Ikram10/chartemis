import { expect, test } from "@playwright/test";

/** V1.1 P0-10: Overview's month line from two months; Compare leads with Rule by rule. */
test("Overview leaves out the month line with one month (the two-month case is unit-tested)", async ({ page }) => {
  for (const route of ["/lab/reports/overview", "/lab/app-shell/reports/overview"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: /Net result/ })).toBeVisible();
    await expect(page.getByText("Best month", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Average per month", { exact: true })).toHaveCount(0);
  }
});

test("Compare puts Rule by rule straight after the verdict, and warns only on rules kept less live", async ({ page }) => {
  await page.goto("/lab/app-shell/backtest/compare");
  const order = await page.locator("main h2").allTextContents();
  const drift = order.indexOf("Rule by rule");
  expect(drift).toBeGreaterThan(order.findIndex((t) => t.startsWith("Live − backtest")));
  expect(drift).toBeLessThan(order.indexOf("Side by side"));
  const table = page.getByRole("region", { name: "Rule by rule" });
  await expect(table.getByText(/kept 5 points or more less often live/)).not.toHaveCount(0);
  // The one rule kept more often live is marked without the warning.
  await expect(table.getByText("(kept 5 points or more often live)")).toHaveCount(1);
});
